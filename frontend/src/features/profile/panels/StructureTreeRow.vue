<script setup lang="ts">
import type { ProfileNode } from '../document/types'

defineProps<{
  node: ProfileNode
  selected: boolean
  depth: number
  swatch: string
  tag: string
  renaming: boolean
  renameDraft: string
  showFold?: boolean
  dropMode?: 'before' | 'inside' | 'after' | null
}>()

const emit = defineEmits<{
  (e: 'select', ev: MouseEvent): void
  (e: 'start-rename'): void
  (e: 'update:renameDraft', v: string): void
  (e: 'commit-rename'): void
  (e: 'cancel-rename'): void
  (e: 'context-menu', ev: MouseEvent): void
  (e: 'toggle-vis'): void
  (e: 'toggle-lock'): void
  (e: 'toggle-fold'): void
  (e: 'drag-start', ev: DragEvent): void
  (e: 'drag-over', ev: DragEvent): void
  (e: 'drop-row'): void
  (e: 'drag-end'): void
}>()
</script>

<template>
  <div
    class="tree-row"
    :style="{ paddingLeft: `${6 + depth * 14}px` }"
    :class="{
      selected,
      hiddenRow: !node.visible,
      dropBefore: dropMode === 'before',
      dropAfter: dropMode === 'after',
      dropInside: dropMode === 'inside',
    }"
    draggable="true"
    @click="emit('select', $event)"
    @dblclick.stop="emit('start-rename')"
    @contextmenu.prevent="emit('context-menu', $event)"
    @dragstart="emit('drag-start', $event)"
    @dragover="emit('drag-over', $event)"
    @drop.prevent="emit('drop-row')"
    @dragend="emit('drag-end')"
  >
    <button
      v-if="showFold && node.type === 'group'"
      type="button"
      class="fold-btn"
      @click.stop="emit('toggle-fold')"
    >{{ node.collapsed ? '▸' : '▾' }}</button>
    <span v-if="node.type === 'group'" class="grp-icon">📁</span>
    <span v-else class="swatch" :style="{ background: swatch }" />
    <input
      v-if="renaming"
      :value="renameDraft"
      class="rename-input"
      @input="emit('update:renameDraft', ($event.target as HTMLInputElement).value)"
      @blur="emit('commit-rename')"
      @keydown.enter.prevent="emit('commit-rename')"
      @keydown.esc.prevent="emit('cancel-rename')"
      @click.stop
    />
    <span v-else class="row-name" title="雙擊改名 · 右鍵選單 · 拖曳排序">{{ node.name }}</span>
    <span v-if="tag && !renaming" class="role-tag" title="重名消歧標籤">{{ tag }}</span>
    <button type="button" class="row-act" :title="node.visible ? '隱藏' : '顯示'" @click.stop="emit('toggle-vis')">
      {{ node.visible ? '👁' : '◌' }}
    </button>
    <button type="button" class="row-act" :title="node.locked ? '解鎖' : '鎖定'" @click.stop="emit('toggle-lock')">
      {{ node.locked ? '🔒' : '🔓' }}
    </button>
  </div>
</template>

<style scoped>
.tree-row {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 6px;
  border-radius: 5px;
  cursor: pointer;
  color: var(--ink-secondary);
  border-top: 2px solid transparent;
  border-bottom: 2px solid transparent;
}
.tree-row:hover { background: var(--surface-hover); }
.tree-row.selected { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.tree-row.hiddenRow { opacity: 0.45; }
.tree-row.dropBefore { border-top-color: var(--accent); }
.tree-row.dropAfter { border-bottom-color: var(--accent); }
.tree-row.dropInside { outline: 1.5px dashed var(--accent); background: var(--accent-soft); }
.fold-btn { border: none; background: transparent; color: var(--muted); font-size: 10px; padding: 0; width: 12px; cursor: pointer; }
.grp-icon { font-size: 11px; flex: none; }
.swatch { width: 10px; height: 10px; border-radius: 2px; border: 1px solid rgba(0, 0, 0, 0.25); flex: none; }
.row-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
.rename-input { flex: 1; min-width: 0; height: 20px; padding: 0 4px; border: 1px solid var(--accent); border-radius: 3px; background: var(--surface); color: var(--ink); font-size: 11.5px; }
.role-tag { font-size: 9.5px; padding: 1px 4px; border-radius: 3px; background: var(--surface-subtle); border: 1px solid var(--line); color: var(--muted); max-width: 60px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-act { border: none; background: transparent; color: var(--muted); padding: 1px 2px; cursor: pointer; opacity: 0.65; font-size: 11px; }
.row-act:hover { opacity: 1; color: var(--ink); }
</style>
