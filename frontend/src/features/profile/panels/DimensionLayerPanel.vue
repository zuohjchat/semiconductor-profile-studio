<script setup lang="ts">
import { computed, ref } from 'vue'
import { DEFAULT_DIMENSION_GROUP_PRESETS, allocateNextDimNumber } from '../annotations/specDimensions'
import { nextUid } from '../commands/bus'
import type { DimensionGroup, DimensionNode } from '../document/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const newGroupName = ref('')
const editingGroupId = ref<string | null>(null)
const editNameDraft = ref('')
const checkedDimIds = ref<string[]>([])
const moveTargetGroupId = ref<string>('__none__')

const groups = computed<DimensionGroup[]>(() => props.store.doc.value.dimensionGroups ?? [])

const activeDimensions = computed<DimensionNode[]>(() =>
  props.store.activeNodes.value.filter((n): n is DimensionNode => n.type === 'dimension'),
)

const ungroupedDimensions = computed(() => {
  const validIds = new Set(groups.value.map((g) => g.id))
  return activeDimensions.value.filter((d) => !d.dimGroupId || !validIds.has(d.dimGroupId))
})

function dimsInGroup(groupId: string): DimensionNode[] {
  return activeDimensions.value.filter((d) => d.dimGroupId === groupId)
}

function createGroup(name?: string, color?: string, id?: string) {
  const label = (name ?? newGroupName.value).trim()
  if (!label) return
  const res = props.store.dispatch({ type: 'dim_group.create', id, name: label, color })
  if (res.ok) {
    newGroupName.value = ''
    props.store.showToast(`已建立標線群組「${label}」`)
  }
}

function toggleGroupVisible(g: DimensionGroup) {
  props.store.ui.dimSoloRestore = null
  props.store.dispatch({ type: 'dim_group.update', id: g.id, visible: !g.visible })
}

function soloGroup(g: DimensionGroup) {
  if (!props.store.ui.dimSoloRestore) {
    const snap: Record<string, boolean> = {}
    for (const item of groups.value) snap[item.id] = item.visible !== false
    props.store.ui.dimSoloRestore = snap
  }
  const vis: Record<string, boolean> = {}
  for (const item of groups.value) vis[item.id] = item.id === g.id
  props.store.dispatch({ type: 'dim_group.set_visibility', visibility: vis })
  props.store.showToast(`已單獨顯示標線群組「${g.name}」`)
}

function restoreVisibility() {
  const snap = props.store.ui.dimSoloRestore
  if (!snap) return
  props.store.dispatch({ type: 'dim_group.set_visibility', visibility: snap })
  props.store.ui.dimSoloRestore = null
  props.store.showToast('已恢復原本的標線群組顯示組合')
}

function setAllGroupsVisible(visible: boolean) {
  if (!groups.value.length) return
  props.store.ui.dimSoloRestore = null
  const vis: Record<string, boolean> = {}
  for (const g of groups.value) vis[g.id] = visible
  props.store.dispatch({ type: 'dim_group.set_visibility', visibility: vis })
}

function startRename(g: DimensionGroup) {
  editingGroupId.value = g.id
  editNameDraft.value = g.name
}

function commitRename(g: DimensionGroup) {
  if (editingGroupId.value !== g.id) return
  const next = editNameDraft.value.trim()
  editingGroupId.value = null
  if (next && next !== g.name) {
    props.store.dispatch({ type: 'dim_group.update', id: g.id, name: next })
  }
}

function deleteGroup(g: DimensionGroup) {
  props.store.dispatch({ type: 'dim_group.delete', id: g.id, reassignToGroupId: null })
  props.store.showToast(`已刪除群組「${g.name}」（成員標線已保留於未分組）`)
}

function addManualDimension() {
  const ab = props.store.activeArtboard.value
  const num = allocateNextDimNumber(props.store.doc.value, ab.id)
  const cx = Math.round(ab.width * 0.45)
  const cy = Math.round(ab.height * 0.22)
  const node: DimensionNode = {
    id: nextUid('dm'),
    type: 'dimension',
    name: `${num} 手動標線`,
    x1: cx - 75, y1: cy, x2: cx + 75, y2: cy,
    labelX: cx, labelY: cy - 15,
    label: `[${num}] 自訂尺寸`,
    dimNumber: num,
    manualNumber: false,
    manualLabelText: true,
    featureKind: 'manual',
    location: 'custom',
    dimGroupId: groups.value[0]?.id ?? null,
    visible: true,
    locked: false,
  }
  const res = props.store.dispatch({ type: 'node.add', node })
  if (res.ok) props.store.showToast(`已新增手動標線 ${num}（可拖曳橘色端點與文字）`)
}

function toggleCheckDim(id: string) {
  const idx = checkedDimIds.value.indexOf(id)
  if (idx >= 0) checkedDimIds.value.splice(idx, 1)
  else checkedDimIds.value.push(id)
}

function moveCheckedToGroup() {
  if (!checkedDimIds.value.length) return
  const target = moveTargetGroupId.value === '__none__' ? null : moveTargetGroupId.value
  const res = props.store.dispatch({
    type: 'dim.assign_group',
    ids: [...checkedDimIds.value],
    dimGroupId: target,
  })
  if (res.ok) {
    props.store.showToast(`已移動 ${checkedDimIds.value.length} 條標線`)
    checkedDimIds.value = []
  }
}

function selectDim(d: DimensionNode, e: MouseEvent) {
  if (e.shiftKey) {
    const idx = props.store.ui.selectedIds.indexOf(d.id)
    if (idx >= 0) props.store.ui.selectedIds.splice(idx, 1)
    else props.store.ui.selectedIds.push(d.id)
  } else {
    props.store.ui.selectedIds = [d.id]
  }
}
</script>

<template>
  <div class="dl-wrap">
    <div class="dl-actions">
      <button type="button" class="dl-btn accent" @click="store.openAutoDimPreview()">📐 自動標線</button>
      <button type="button" class="dl-btn" @click="addManualDimension">＋ 手動</button>
      <button type="button" class="dl-btn icon" title="全部顯示" @click="setAllGroupsVisible(true)">全顯</button>
      <button type="button" class="dl-btn icon" title="全部隱藏" @click="setAllGroupsVisible(false)">全隱</button>
    </div>

    <div v-if="store.ui.dimSoloRestore" class="solo-bar">
      <span>獨顯模式中</span>
      <button type="button" class="solo-restore" @click="restoreVisibility">恢復原顯示組合</button>
    </div>

    <div class="dl-create">
      <input
        v-model="newGroupName"
        class="dl-in"
        placeholder="新增標線群組（如 Contact）"
        @keydown.enter="createGroup()"
      />
      <button type="button" class="dl-btn" @click="createGroup()">新增</button>
    </div>

    <div class="preset-chips">
      <button
        v-for="p in DEFAULT_DIMENSION_GROUP_PRESETS.filter((pr) => !groups.some((g) => g.id === pr.id || g.name === pr.name))"
        :key="p.id"
        type="button"
        class="p-chip"
        @click="createGroup(p.name, p.color, p.id)"
      >+ {{ p.name }}</button>
    </div>

    <div v-if="checkedDimIds.length" class="batch-move">
      <span>已勾選 {{ checkedDimIds.length }} 筆 →</span>
      <select v-model="moveTargetGroupId" class="dl-sel">
        <option value="__none__">未分組</option>
        <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>
      <button type="button" class="dl-btn accent" @click="moveCheckedToGroup">移動</button>
    </div>

    <div class="dl-scroll">
      <div v-for="g in groups" :key="g.id" class="grp-card" :class="{ hiddenGrp: !g.visible }">
        <div class="grp-hdr">
          <span class="grp-dot" :style="{ background: g.color || '#2563eb' }" />
          <input
            v-if="editingGroupId === g.id"
            v-model="editNameDraft"
            class="grp-rename"
            @blur="commitRename(g)"
            @keydown.enter="commitRename(g)"
          />
          <span v-else class="grp-name" @dblclick="startRename(g)">{{ g.name }} ({{ dimsInGroup(g.id).length }})</span>
          <button type="button" class="g-mini" title="單獨顯示此群組" @click="soloGroup(g)">獨顯</button>
          <button type="button" class="g-mini" :title="g.visible ? '隱藏群組' : '顯示群組'" @click="toggleGroupVisible(g)">
            {{ g.visible ? '👁' : '◌' }}
          </button>
          <button type="button" class="g-mini danger" title="刪除群組（保留標線）" @click="deleteGroup(g)">✕</button>
        </div>

        <div v-for="d in dimsInGroup(g.id)" :key="d.id" class="dim-item" :class="{ selected: store.ui.selectedIds.includes(d.id) }" @click="selectDim(d, $event)">
          <input type="checkbox" :checked="checkedDimIds.includes(d.id)" @click.stop @change="toggleCheckDim(d.id)" />
          <span v-if="d.dimNumber" class="dim-num">{{ d.dimNumber }}</span>
          <span class="dim-lbl" :title="d.label">{{ d.label }}</span>
          <span v-if="d.status === 'detached'" class="st-badge err">失聯</span>
          <span v-else-if="d.status === 'missing_spec'" class="st-badge warn">缺值</span>
        </div>
      </div>

      <div v-if="ungroupedDimensions.length" class="grp-card">
        <div class="grp-hdr">
          <span class="grp-dot" style="background: #64748b" />
          <span class="grp-name">未分組標線 ({{ ungroupedDimensions.length }})</span>
        </div>
        <div v-for="d in ungroupedDimensions" :key="d.id" class="dim-item" :class="{ selected: store.ui.selectedIds.includes(d.id) }" @click="selectDim(d, $event)">
          <input type="checkbox" :checked="checkedDimIds.includes(d.id)" @click.stop @change="toggleCheckDim(d.id)" />
          <span v-if="d.dimNumber" class="dim-num">{{ d.dimNumber }}</span>
          <span class="dim-lbl" :title="d.label">{{ d.label }}</span>
          <span v-if="d.status === 'detached'" class="st-badge err">失聯</span>
          <span v-else-if="d.status === 'missing_spec'" class="st-badge warn">缺值</span>
        </div>
      </div>

      <div v-if="!groups.length && !ungroupedDimensions.length" class="dl-empty">
        尚無工程規格標線，點擊上方「📐 自動標線」即可依結構幾何與規格快速建立。
      </div>
    </div>
  </div>
</template>

<style scoped>
.dl-wrap { display: flex; flex-direction: column; flex: 1; min-height: 0; gap: 6px; padding: 6px; }
.dl-actions { display: flex; gap: 4px; flex-wrap: wrap; }
.dl-btn {
  height: 25px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px;
  background: var(--surface-subtle); color: var(--ink); font-size: 10.5px; font-weight: 600; cursor: pointer;
}
.dl-btn.accent { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.dl-btn.icon { padding: 0 5px; }
.solo-bar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 4px 7px; border-radius: 5px; background: rgba(37, 99, 235, 0.12); font-size: 10.5px; color: var(--accent); font-weight: 600;
}
.solo-restore { border: none; background: var(--accent); color: #fff; border-radius: 4px; padding: 2px 6px; font-size: 10px; cursor: pointer; }
.dl-create { display: flex; gap: 4px; }
.dl-in, .dl-sel {
  flex: 1; min-width: 0; height: 25px; padding: 0 6px; border: 1px solid var(--line); border-radius: 5px;
  background: var(--surface-subtle); color: var(--ink); font-size: 11px;
}
.preset-chips { display: flex; flex-wrap: wrap; gap: 3px; }
.p-chip {
  border: 1px dashed var(--line-strong); border-radius: 4px; background: transparent;
  color: var(--muted); font-size: 9.5px; padding: 1px 5px; cursor: pointer;
}
.p-chip:hover { color: var(--accent); border-color: var(--accent); }
.batch-move { display: flex; align-items: center; gap: 4px; font-size: 10.5px; padding: 4px 6px; background: var(--accent-soft); border-radius: 5px; }
.dl-scroll { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
.grp-card { border: 1px solid var(--line); border-radius: 6px; background: var(--surface-subtle); overflow: hidden; }
.grp-card.hiddenGrp { opacity: 0.55; }
.grp-hdr { display: flex; align-items: center; gap: 4px; padding: 5px 6px; border-bottom: 1px solid var(--line); }
.grp-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.grp-name { flex: 1; font-size: 11px; font-weight: 700; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.grp-rename { flex: 1; height: 20px; font-size: 11px; padding: 0 4px; border: 1px solid var(--accent); border-radius: 3px; background: var(--surface); color: var(--ink); }
.g-mini { border: none; background: transparent; color: var(--muted); font-size: 10px; cursor: pointer; padding: 1px 4px; border-radius: 3px; }
.g-mini:hover { background: var(--surface-hover); color: var(--ink); }
.g-mini.danger:hover { color: #dc2626; }
.dim-item { display: flex; align-items: center; gap: 4px; padding: 4px 6px; font-size: 10.5px; cursor: pointer; border-bottom: 1px solid color-mix(in srgb, var(--line) 45%, transparent); }
.dim-item:last-child { border-bottom: none; }
.dim-item:hover { background: var(--surface-hover); }
.dim-item.selected { background: var(--accent-soft); font-weight: 600; }
.dim-num { font-family: var(--font-mono); font-size: 9.5px; font-weight: 700; color: var(--accent); flex: none; }
.dim-lbl { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); }
.st-badge { font-size: 9px; padding: 1px 4px; border-radius: 3px; font-weight: 700; flex: none; }
.st-badge.err { background: rgba(220, 38, 38, 0.14); color: #dc2626; }
.st-badge.warn { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.dl-empty { padding: 14px 8px; font-size: 11px; color: var(--muted); text-align: center; line-height: 1.45; }
</style>
