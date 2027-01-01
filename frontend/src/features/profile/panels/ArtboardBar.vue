<script setup lang="ts">
import { nextTick, ref } from 'vue'
import type { Artboard } from '../document/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()
const emit = defineEmits<{ (e: 'zoom-fit'): void }>()

const renamingId = ref<string | null>(null)
const renameDraft = ref('')

function switchAb(id: string) {
  props.store.switchArtboard(id)
  if (!props.store.ui.compareMode) emit('zoom-fit')
}

function startRename(ab: Artboard) {
  renamingId.value = ab.id
  renameDraft.value = ab.name
  nextTick(() => {
    const el = document.querySelector<HTMLInputElement>('.ab-rename-input')
    el?.focus()
    el?.select()
  })
}

function commitRename(ab: Artboard) {
  if (renamingId.value !== ab.id) return
  const next = renameDraft.value.trim()
  renamingId.value = null
  if (next && next !== ab.name) {
    props.store.dispatch({ type: 'doc.rename_artboard', artboardId: ab.id, name: next })
  }
}

function addBlank() {
  const n = props.store.doc.value.artboards.length + 1
  const res = props.store.dispatch({ type: 'doc.create_artboard', name: `Step ${n}` })
  if (res.ok) {
    props.store.showToast(`已新增空白畫板「Step ${n}」`)
    emit('zoom-fit')
  }
}

function duplicateCurrent() {
  const ab = props.store.activeArtboard.value
  const count = props.store.doc.value.artboards.length
  const name = `Exp ${String.fromCharCode(64 + count)}`
  const res = props.store.dispatch({ type: 'doc.create_artboard', name, copyFromId: ab.id })
  if (res.ok) {
    props.store.showToast(`已複製「${ab.name}」為「${name}」`)
    emit('zoom-fit')
  }
}

function deleteAb(ab: Artboard) {
  const res = props.store.dispatch({ type: 'doc.delete_artboard', artboardId: ab.id })
  if (res.ok) {
    props.store.showToast(`已刪除畫板「${ab.name}」`)
    emit('zoom-fit')
  }
}

function toggleCompare() {
  props.store.ui.compareMode = !props.store.ui.compareMode
  props.store.showToast(props.store.ui.compareMode ? '已切換至多畫板並排比較檢視' : '已返回單畫板編輯模式')
  nextTick(() => emit('zoom-fit'))
}

function syncStyleAcrossArtboards() {
  const src = props.store.activeArtboard.value
  const targets = props.store.doc.value.artboards.map((a) => a.id)
  const res = props.store.dispatch({
    type: 'artboard.sync_style',
    sourceArtboardId: src.id,
    targetArtboardIds: targets,
    pubStyle: props.store.doc.value.pubStyle,
    syncAnnotations: true,
  })
  if (res.ok) {
    props.store.showToast(`已同步出版樣式至全部 ${targets.length} 張畫板（不改動工程數值，Ctrl+Z 可復原）`)
  }
}
</script>

<template>
  <div class="ab-bar" role="tablist" aria-label="多畫板分頁列">
    <div class="ab-tabs">
      <div
        v-for="ab in store.doc.value.artboards"
        :key="ab.id"
        class="ab-tab"
        :class="{ active: ab.id === store.activeArtboard.value.id }"
        role="tab"
        :aria-selected="ab.id === store.activeArtboard.value.id"
        @click="switchAb(ab.id)"
        @dblclick.stop="startRename(ab)"
      >
        <input
          v-if="renamingId === ab.id"
          v-model="renameDraft"
          class="ab-rename-input"
          @blur="commitRename(ab)"
          @keydown.enter.prevent="commitRename(ab)"
          @keydown.esc.prevent="renamingId = null"
          @click.stop
        />
        <span v-else class="ab-name" title="雙擊重新命名畫板">{{ ab.name }}</span>
        <button
          v-if="store.doc.value.artboards.length > 1"
          type="button"
          class="ab-del"
          title="刪除畫板"
          @click.stop="deleteAb(ab)"
        >×</button>
      </div>
    </div>

    <div class="ab-actions">
      <button type="button" class="ab-btn" title="新增空白畫板" @click="addBlank">＋ 空白</button>
      <button type="button" class="ab-btn" title="複製目前畫板（Baseline / Exp A / Exp B）" @click="duplicateCurrent">⧉ 複製畫板</button>
      <button
        v-if="store.doc.value.artboards.length > 1"
        type="button"
        class="ab-btn"
        title="將目前畫板的出版樣式與可配對標註位置同步至全部畫板（不更動工程數值）"
        @click="syncStyleAcrossArtboards"
      >🎨 同步樣式</button>
      <button
        type="button"
        class="ab-btn"
        :class="{ active: store.ui.compareMode }"
        title="切換單畫板編輯與多畫板並排比較檢視"
        @click="toggleCompare"
      >{{ store.ui.compareMode ? '◫ 並排比較中' : '◫ 並排比較' }}</button>
    </div>
  </div>
</template>

<style scoped>
.ab-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 30px;
  padding: 0 10px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  flex: none;
  z-index: 18;
}
.ab-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  min-width: 0;
}
.ab-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.ab-tab:hover { background: var(--surface-hover); color: var(--ink); }
.ab-tab.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}
.ab-rename-input {
  width: 90px;
  height: 18px;
  padding: 0 4px;
  border: 1px solid var(--accent);
  border-radius: 3px;
  background: var(--surface);
  color: var(--ink);
  font-size: 11px;
}
.ab-del {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  padding: 0 2px;
  cursor: pointer;
  line-height: 1;
}
.ab-del:hover { color: #dc2626; }
.ab-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}
.ab-btn {
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.ab-btn:hover { background: var(--surface-hover); color: var(--ink); }
.ab-btn.active { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
</style>
