<script setup lang="ts">
import { ref } from 'vue'
import type { ReviewGroup } from '../state/aiReplay'

const props = defineProps<{
  groups: ReviewGroup[]
  checked: string[]
  blockedNote: string
  sourceLabel?: string
  showGhost?: boolean
  busy: boolean
  canApply: boolean
  createdIds?: string[]
}>()

const emit = defineEmits<{
  toggle: [string]
  selectAll: []
  preview: [boolean]
  focusNode: [string | null]
  apply: []
  discard: []
}>()

const detailsExpanded = ref(props.groups.length <= 5)

function groupTargetId(g: ReviewGroup): string | null {
  for (const cmd of g.commands) {
    if (cmd.type === 'node.update') return cmd.id
    if (cmd.type === 'node.add') return cmd.node.id
    if (cmd.type === 'spec.set') return cmd.nodeId
  }
  return props.createdIds?.[0] ?? null
}

function groupKind(g: ReviewGroup): 'added' | 'modified' | 'board' {
  const first = g.commands[0]
  if (!first) return 'modified'
  if (first.type === 'node.add' || first.type === 'module.insert') return 'added'
  if (first.type === 'artboard.sync_style') return 'board'
  return 'modified'
}
</script>

<template>
  <div class="ai-review-summary">
    <div class="ai-summary-left">
      <span class="ai-badge-ok">可採用 {{ groups.length }} 組</span>
      <span v-if="blockedNote" class="ai-badge-warn" :title="blockedNote">部分受限已略過</span>
      <span v-if="sourceLabel" class="ai-ver">{{ sourceLabel }}</span>
    </div>
    <div class="ai-summary-right">
      <button
        type="button"
        class="ai-btn sm"
        :class="{ active: showGhost === false }"
        :disabled="busy"
        title="點擊或按住切換原圖與候選預覽"
        @pointerdown="emit('preview', false)"
        @pointerup="emit('preview', true)"
        @pointerleave="showGhost === false && emit('preview', true)"
        @click="emit('preview', showGhost === false)"
      >{{ showGhost === false ? '👁 檢視原圖中' : '👁 暫看原圖' }}</button>
      <button type="button" class="ai-btn sm" @click="detailsExpanded = !detailsExpanded">
        {{ detailsExpanded ? '收合明細' : '展開明細' }}
      </button>
    </div>
  </div>

  <div v-if="blockedNote" class="ai-banner warn">{{ blockedNote }}</div>

  <div v-if="detailsExpanded" class="ai-group-list">
    <label
      v-for="g in groups"
      :key="g.id"
      class="ai-group-row"
      :class="{
        disabled: g.dependsOn.some((id) => !checked.includes(id)),
        unchecked: !checked.includes(g.id),
      }"
      @mouseenter="emit('focusNode', groupTargetId(g))"
      @mouseleave="emit('focusNode', null)"
    >
      <input
        type="checkbox"
        :checked="checked.includes(g.id)"
        :disabled="busy || g.dependsOn.some((id) => !checked.includes(id))"
        @change="emit('toggle', g.id)"
      />
      <span class="ai-g-kind" :class="groupKind(g)">
        {{ groupKind(g) === 'added' ? '+' : groupKind(g) === 'board' ? '◈' : '~' }}
      </span>
      <span class="ai-g-body">
        <span class="ai-g-label">{{ g.label }}</span>
        <span v-if="g.dependsOn.length" class="ai-g-dep">
          {{ g.dependsOn.some((id) => !checked.includes(id)) ? `需先勾選 ${g.dependsOn.join(', ')}` : `依賴 ${g.dependsOn.join(', ')}` }}
        </span>
      </span>
    </label>
  </div>

  <footer class="ai-actions">
    <button
      v-if="checked.length < groups.length"
      type="button"
      class="ai-btn"
      :disabled="busy"
      @click="emit('selectAll')"
    >全選 ({{ groups.length }})</button>
    <button
      type="button"
      class="ai-btn adopt"
      :disabled="busy || !canApply || !checked.length"
      @click="emit('apply')"
    >
      {{ checked.length === groups.length ? `全部採用 (${checked.length})` : `採用所選 (${checked.length})` }}
    </button>
    <button type="button" class="ai-btn" :disabled="busy" @click="emit('discard')">捨棄</button>
  </footer>
</template>

<style scoped>
.ai-review-summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ai-summary-left, .ai-summary-right { display: flex; align-items: center; gap: 6px; }
.ai-badge-ok { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: var(--radius-pill); background: var(--success-soft); color: var(--success); border: 1px solid var(--success-border); }
.ai-badge-warn { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: var(--radius-pill); background: var(--warning-soft); color: var(--warning); border: 1px solid var(--warning-border); }
.ai-ver { font-family: var(--font-mono); font-size: 10.5px; padding: 1px 5px; border-radius: var(--radius-sm); background: var(--surface-recessed); color: var(--muted); }
.ai-banner.warn { font-size: 11.5px; padding: 6px 8px; border-radius: var(--radius-sm); background: var(--warning-soft); color: var(--warning); border: 1px solid var(--warning-border); }
.ai-group-list { display: flex; flex-direction: column; gap: 4px; max-height: 200px; overflow-y: auto; padding: 4px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.ai-group-row { display: flex; align-items: flex-start; gap: 7px; padding: 6px 8px; border-radius: var(--radius-sm); cursor: pointer; transition: background var(--duration-fast) var(--ease); }
.ai-group-row:hover { background: var(--surface-hover); }
.ai-group-row.disabled { opacity: 0.55; cursor: not-allowed; }
.ai-group-row.unchecked .ai-g-label { text-decoration: line-through; color: var(--muted); }
.ai-g-kind { width: 18px; height: 18px; border-radius: 4px; display: grid; place-items: center; font-size: 11px; font-weight: 700; flex-shrink: 0; margin-top: 1px; }
.ai-g-kind.added { background: rgba(16, 185, 129, 0.14); color: #059669; }
.ai-g-kind.modified { background: rgba(14, 165, 233, 0.14); color: #0284c7; }
.ai-g-kind.board { background: var(--accent-soft); color: var(--accent); }
.ai-g-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ai-g-label { font-size: 12px; color: var(--ink); font-family: var(--font-mono); overflow-wrap: anywhere; }
.ai-g-dep { font-size: 10.5px; color: var(--warning); font-weight: 600; }
.ai-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding-top: 2px; }
.ai-btn { height: 32px; padding: 0 11px; border-radius: var(--radius); border: 1px solid var(--line-strong); background: var(--surface-subtle); color: var(--ink); font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.ai-btn.sm { height: 26px; padding: 0 8px; font-size: 11px; border-radius: var(--radius-sm); }
.ai-btn:hover:not(:disabled) { background: var(--surface-hover); }
.ai-btn.adopt { background: #059669; border-color: #059669; color: #ffffff; font-weight: 600; }
.ai-btn.adopt:hover:not(:disabled) { background: #047857; }
.ai-btn.active { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.ai-btn:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
