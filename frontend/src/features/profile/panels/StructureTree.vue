<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ProfileNode } from '../document/types'
import { getMaterialColor } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()
const query = ref('')

const duplicateNames = computed(() => {
  const counts = new Map<string, number>()
  for (const n of props.store.activeNodes.value) {
    counts.set(n.name, (counts.get(n.name) ?? 0) + 1)
  }
  const dup = new Set<string>()
  counts.forEach((c, k) => { if (c > 1) dup.add(k) })
  return dup
})

const groups = computed(() => {
  const q = query.value.trim().toLowerCase()
  const nodes = props.store.activeNodes.value
  const match = (n: ProfileNode) =>
    !q ||
    n.name.toLowerCase().includes(q) ||
    (n.roleTag ?? '').toLowerCase().includes(q) ||
    ('label' in n && (n.label ?? '').toLowerCase().includes(q))

  const sections = [
    { title: '群組 (Groups)', items: nodes.filter((n) => n.type === 'group') },
    { title: '溝槽與分支 (Trenches / Branches)', items: nodes.filter((n) => n.type === 'trench' || n.type === 'branch') },
    { title: '摻雜與自由路徑 (Implants / Paths)', items: nodes.filter((n) => n.type === 'implant' || n.type === 'path') },
    { title: '材料疊層 (Layers)', items: nodes.filter((n) => n.type === 'layer').reverse() },
    { title: '標註與製程符號', items: nodes.filter((n) => n.type === 'arrowGroup' || n.type === 'callout' || n.type === 'dimension') },
  ]
  return sections
    .map((s) => ({ title: s.title, items: s.items.filter(match) }))
    .filter((s) => s.items.length > 0)
})

function swatchColor(n: ProfileNode): string {
  const style = props.store.doc.value.pubStyle
  if (n.type === 'trench' || n.type === 'branch') return getMaterialColor(n.fillMat, style)
  if (n.type === 'layer' || n.type === 'implant' || n.type === 'path') return getMaterialColor(n.mat, style)
  return '#94a3b8'
}

function disambiguateTag(n: ProfileNode): string {
  if (n.roleTag) return n.roleTag
  if (!duplicateNames.value.has(n.name)) return ''
  return n.id.slice(-4)
}

function onSelect(n: ProfileNode, e: MouseEvent) {
  if (e.shiftKey) {
    const idx = props.store.ui.selectedIds.indexOf(n.id)
    if (idx >= 0) props.store.ui.selectedIds.splice(idx, 1)
    else props.store.ui.selectedIds.push(n.id)
  } else {
    props.store.ui.selectedIds = [n.id]
  }
}

function toggleVis(n: ProfileNode) {
  props.store.dispatch({ type: 'node.update', id: n.id, patch: { visible: !n.visible } })
}

function toggleLock(n: ProfileNode) {
  props.store.dispatch({ type: 'node.update', id: n.id, patch: { locked: !n.locked } })
}
</script>

<template>
  <aside
    class="tree-panel"
    :class="{ collapsed: store.ui.leftCollapsed, hud: store.ui.workspace === 'hud' }"
    aria-label="結構樹"
  >
    <div class="panel-hdr">
      <span class="panel-title">
        結構樹
        <span class="count-pill">{{ store.activeNodes.value.length }}</span>
      </span>
      <button
        type="button"
        class="mini-btn"
        title="收合結構樹"
        @click="store.ui.leftCollapsed = true"
      >‹</button>
    </div>

    <div class="search-wrap">
      <input
        v-model="query"
        class="search-input"
        type="search"
        placeholder="搜尋材料、溝槽、角色標籤..."
      />
    </div>

    <div class="tree-body" role="tree">
      <template v-for="sec in groups" :key="sec.title">
        <div class="grp-hdr">{{ sec.title }}</div>
        <div
          v-for="n in sec.items"
          :key="n.id"
          class="tree-row"
          :class="{
            selected: store.ui.selectedIds.includes(n.id),
            hiddenRow: !n.visible,
            indented: Boolean(n.parentId),
          }"
          @click="onSelect(n, $event)"
        >
          <span class="swatch" :style="{ background: swatchColor(n) }" />
          <span class="row-name">{{ n.name }}</span>
          <span v-if="disambiguateTag(n)" class="role-tag" title="重名消歧標籤">
            {{ disambiguateTag(n) }}
          </span>
          <button
            type="button"
            class="row-act"
            :title="n.visible ? '隱藏' : '顯示'"
            @click.stop="toggleVis(n)"
          >{{ n.visible ? '👁' : '◌' }}</button>
          <button
            type="button"
            class="row-act"
            :title="n.locked ? '解鎖' : '鎖定'"
            @click.stop="toggleLock(n)"
          >{{ n.locked ? '🔒' : '🔓' }}</button>
        </div>
      </template>
    </div>
  </aside>
</template>

<style scoped>
.tree-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--surface);
  border-right: 1px solid var(--line);
  overflow: hidden;
  z-index: 20;
}
.tree-panel.collapsed { display: none; }
.tree-panel.hud {
  position: absolute;
  left: 12px;
  top: 12px;
  bottom: 66px;
  width: 230px;
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  box-shadow: var(--shadow-lg);
}
.panel-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 34px;
  padding: 0 10px;
  border-bottom: 1px solid var(--line);
  flex: none;
}
.panel-title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-secondary);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.count-pill {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 99px;
  background: var(--surface-subtle);
  color: var(--muted);
}
.mini-btn {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: 15px;
  cursor: pointer;
}
.mini-btn:hover { background: var(--surface-hover); color: var(--ink); }
.search-wrap {
  padding: 7px 8px;
  border-bottom: 1px solid var(--line);
  flex: none;
}
.search-input {
  width: 100%;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--ink);
  font-size: 11.5px;
}
.search-input:focus { outline: none; border-color: var(--accent); background: var(--surface); }
.tree-body {
  flex: 1;
  overflow-y: auto;
  padding: 4px 5px;
}
.grp-hdr {
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  padding: 7px 6px 3px;
  letter-spacing: 0.03em;
}
.tree-row {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 6px;
  border-radius: 5px;
  cursor: pointer;
  color: var(--ink-secondary);
}
.tree-row.indented { padding-left: 18px; }
.tree-row:hover { background: var(--surface-hover); }
.tree-row.selected {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}
.tree-row.hiddenRow { opacity: 0.45; }
.swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  border: 1px solid rgba(0, 0, 0, 0.25);
  flex: none;
}
.row-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
}
.role-tag {
  font-size: 9.5px;
  padding: 1px 4px;
  border-radius: 3px;
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  color: var(--muted);
  max-width: 68px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-act {
  border: none;
  background: transparent;
  color: var(--muted);
  padding: 1px 2px;
  cursor: pointer;
  opacity: 0.65;
  font-size: 11px;
}
.row-act:hover { opacity: 1; color: var(--ink); }
</style>
