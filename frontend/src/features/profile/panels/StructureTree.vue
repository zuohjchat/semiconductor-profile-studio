<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { GroupNode, ProfileNode } from '../document/types'
import { getMaterialColor } from '../materials/catalog'
import { createBasicShapeNode, createNodeFromTool, type StudioStore } from '../state/studioStore'
import DimensionLayerPanel from './DimensionLayerPanel.vue'
import StructureTreeRow from './StructureTreeRow.vue'

const props = defineProps<{ store: StudioStore }>()
const query = ref('')
const addMenuOpen = ref(false)
const addMenuPos = ref({ x: 160, y: 78 })
const renamingId = ref<string | null>(null)
const renameDraft = ref('')
const draggingId = ref<string | null>(null)
const dropTargetId = ref<string | null>(null)
const dropMode = ref<'before' | 'inside' | 'after' | null>(null)

const duplicateNames = computed(() => {
  const counts = new Map<string, number>()
  for (const n of props.store.activeNodes.value) counts.set(n.name, (counts.get(n.name) ?? 0) + 1)
  const dup = new Set<string>()
  counts.forEach((c, k) => { if (c > 1) dup.add(k) })
  return dup
})

function matchesQuery(n: ProfileNode): boolean {
  const q = query.value.trim().toLowerCase()
  if (!q) return true
  return (
    n.name.toLowerCase().includes(q) ||
    (n.roleTag ?? '').toLowerCase().includes(q) ||
    ('label' in n && (n.label ?? '').toLowerCase().includes(q))
  )
}

const categoryGroups = computed(() => {
  const nodes = props.store.activeNodes.value
  const sections = [
    { title: '群組 (Groups)', items: nodes.filter((n) => n.type === 'group') },
    { title: '溝槽與分支 (Trenches / Branches)', items: nodes.filter((n) => n.type === 'trench' || n.type === 'branch') },
    { title: '摻雜與自由路徑 (Implants / Paths)', items: nodes.filter((n) => n.type === 'implant' || n.type === 'path') },
    { title: '材料疊層 (Layers)', items: nodes.filter((n) => n.type === 'layer').reverse() },
    {
      title: '標註與製程符號',
      items: nodes.filter((n) =>
        n.type === 'arrowGroup' || n.type === 'callout' || n.type === 'dimension' ||
        n.type === 'insetZoom' || n.type === 'breakLine' || n.type === 'sectionLine',
      ),
    },
  ]
  return sections.map((s) => ({ title: s.title, items: s.items.filter(matchesQuery) })).filter((s) => s.items.length > 0)
})

const zOrderItems = computed(() => {
  const ordered = [...props.store.activeNodes.value].reverse()
  const out: { node: ProfileNode; depth: number }[] = []
  const visited = new Set<string>()
  const pushChildren = (grp: GroupNode, depth: number) => {
    if (grp.collapsed) return
    for (const cid of [...grp.childIds].reverse()) {
      const c = props.store.doc.value.nodes[cid]
      if (!c || visited.has(c.id)) continue
      visited.add(c.id)
      if (matchesQuery(c)) out.push({ node: c, depth })
      if (c.type === 'group') pushChildren(c, depth + 1)
    }
  }
  for (const n of ordered) {
    if (visited.has(n.id) || (n.parentId && props.store.doc.value.nodes[n.parentId]?.type === 'group')) continue
    visited.add(n.id)
    if (matchesQuery(n)) out.push({ node: n, depth: 0 })
    if (n.type === 'group') pushChildren(n, 1)
  }
  return out
})

function swatchColor(n: ProfileNode): string {
  const style = props.store.doc.value.pubStyle
  if (n.type === 'trench' || n.type === 'branch') return getMaterialColor(n.fillMat, style)
  if (n.type === 'layer' || n.type === 'implant' || n.type === 'path') return getMaterialColor(n.mat, style)
  return '#94a3b8'
}

function disambiguateTag(n: ProfileNode): string {
  if (n.roleTag) return n.roleTag
  return duplicateNames.value.has(n.name) ? n.id.slice(-4) : ''
}

function onSelect(n: ProfileNode, e: MouseEvent) {
  if (e.shiftKey) {
    const idx = props.store.ui.selectedIds.indexOf(n.id)
    if (idx >= 0) props.store.ui.selectedIds.splice(idx, 1)
    else props.store.ui.selectedIds.push(n.id)
  } else props.store.ui.selectedIds = [n.id]
}

function onContextMenu(n: ProfileNode, e: MouseEvent) {
  if (!props.store.ui.selectedIds.includes(n.id)) props.store.ui.selectedIds = [n.id]
  props.store.ui.contextMenu = { open: true, x: e.clientX, y: e.clientY, nodeId: n.id }
}

function startRename(n: ProfileNode) {
  if (n.locked) return
  renamingId.value = n.id
  renameDraft.value = n.name
  nextTick(() => {
    const input = document.querySelector<HTMLInputElement>('.rename-input')
    input?.focus(); input?.select()
  })
}

function commitRename(n: ProfileNode) {
  if (renamingId.value !== n.id) return
  const trimmed = renameDraft.value.trim()
  renamingId.value = null
  if (trimmed && trimmed !== n.name) props.store.dispatch({ type: 'node.update', id: n.id, patch: { name: trimmed } })
}

function toggleAddMenu(e: MouseEvent) {
  if (!addMenuOpen.value) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    addMenuPos.value = { x: Math.max(8, rect.right - 158), y: rect.bottom + 4 }
  }
  addMenuOpen.value = !addMenuOpen.value
}

function quickAdd(kind: 'group' | 'layer' | 'trench' | 'shape' | 'implant' | 'callout') {
  addMenuOpen.value = false
  const ab = props.store.activeArtboard.value
  if (kind === 'group') {
    const res = props.store.dispatch({ type: 'node.create_group', name: '空白群組資料夾' })
    if (res.ok) props.store.showToast('已建立空白群組資料夾')
    return
  }
  const node = kind === 'shape' ? createBasicShapeNode('rect', ab.width * 0.45, ab.height * 0.42) : createNodeFromTool(kind, ab.width * 0.45, ab.height * 0.42)
  if (node) {
    const res = props.store.dispatch({ type: 'node.add', node })
    if (res.ok) props.store.showToast(`已新增「${node.name}」`)
  }
}

function onDragStart(n: ProfileNode, e: DragEvent) {
  draggingId.value = n.id
  e.dataTransfer?.setData('text/plain', n.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDragOverRow(target: ProfileNode, e: DragEvent) {
  if (!draggingId.value || draggingId.value === target.id) return
  e.preventDefault()
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const relY = (e.clientY - rect.top) / rect.height
  dropTargetId.value = target.id
  dropMode.value = target.type === 'group' && relY > 0.25 && relY < 0.75 ? 'inside' : relY < 0.5 ? 'before' : 'after'
}

function onDropRow(target: ProfileNode) {
  const srcId = draggingId.value
  const mode = dropMode.value
  draggingId.value = null; dropTargetId.value = null; dropMode.value = null
  if (!srcId || srcId === target.id) return
  if (mode === 'inside' && target.type === 'group') {
    const res = props.store.dispatch({ type: 'node.set_parent', id: srcId, parentId: target.id })
    if (res.ok) props.store.showToast(`已移入群組「${target.name}」`)
    return
  }
  const nodeIds = props.store.activeArtboard.value.nodeIds
  const targetIdx = nodeIds.indexOf(target.id)
  if (targetIdx < 0) return
  const isRev = props.store.ui.treeViewMode === 'zorder'
  const nextIdx = isRev ? (mode === 'before' ? targetIdx + 1 : targetIdx) : (mode === 'before' ? targetIdx : targetIdx + 1)
  const cmds: Parameters<StudioStore['dispatchBatch']>[0] = [
    { type: 'node.reorder', id: srcId, targetIndex: Math.min(nodeIds.length - 1, Math.max(0, nextIdx)) },
  ]
  const srcNode = props.store.doc.value.nodes[srcId]
  if (srcNode && srcNode.parentId !== (target.parentId ?? null)) {
    cmds.push({ type: 'node.set_parent', id: srcId, parentId: target.parentId ?? null })
  }
  props.store.dispatchBatch(cmds)
}

function onDropRoot() {
  const srcId = draggingId.value
  draggingId.value = null; dropTargetId.value = null; dropMode.value = null
  if (!srcId) return
  const srcNode = props.store.doc.value.nodes[srcId]
  if (srcNode?.parentId) {
    props.store.dispatch({ type: 'node.set_parent', id: srcId, parentId: null })
    props.store.showToast(`已將「${srcNode.name}」移出至根層級`)
  }
}
</script>

<template>
  <aside class="tree-panel" :class="{ collapsed: store.ui.leftCollapsed, hud: store.ui.workspace === 'hud' }" aria-label="結構樹">
    <div class="panel-hdr">
      <div class="mode-switch">
        <button type="button" class="ms-btn" :class="{ active: store.ui.leftTab === 'tree' }" @click="store.ui.leftTab = 'tree'">
          結構樹 <span class="count-pill">{{ store.activeNodes.value.length }}</span>
        </button>
        <button type="button" class="ms-btn" :class="{ active: store.ui.leftTab === 'dimLayers' }" @click="store.ui.leftTab = 'dimLayers'">
          標線分層
        </button>
      </div>
      <div class="hdr-actions">
        <div class="add-wrap">
          <button type="button" class="mini-btn add-btn" title="快速新增物件或空白群組" aria-label="快速新增" @click.stop="toggleAddMenu">＋</button>
          <Teleport to="body">
            <div v-if="addMenuOpen" class="menu-backdrop" @click="addMenuOpen = false">
              <div class="add-menu" :style="{ left: `${addMenuPos.x}px`, top: `${addMenuPos.y}px` }" role="menu" @click.stop>
                <button type="button" class="add-item" @click="quickAdd('group')">📁 空白群組資料夾</button>
                <button type="button" class="add-item" @click="quickAdd('layer')">▭ 材料疊層</button>
                <button type="button" class="add-item" @click="quickAdd('trench')">⊔ 溝槽</button>
                <button type="button" class="add-item" @click="quickAdd('shape')">▢ 基本形狀</button>
                <button type="button" class="add-item" @click="quickAdd('implant')">⬭ 摻雜區</button>
                <button type="button" class="add-item" @click="quickAdd('callout')">⟋ 標註引線</button>
              </div>
            </div>
          </Teleport>
        </div>
        <button type="button" class="mini-btn" title="收合結構樹" @click="store.ui.leftCollapsed = true">‹</button>
      </div>
    </div>

    <DimensionLayerPanel v-if="store.ui.leftTab === 'dimLayers'" :store="store" />

    <template v-else>
    <div class="view-tabs" role="tablist" aria-label="結構樹檢視模式">
      <button type="button" class="vtab" :class="{ active: store.ui.treeViewMode === 'category' }" @click="store.ui.treeViewMode = 'category'">依結構分類</button>
      <button type="button" class="vtab" :class="{ active: store.ui.treeViewMode === 'zorder' }" @click="store.ui.treeViewMode = 'zorder'">依繪製順序</button>
    </div>

    <div class="search-wrap">
      <input v-model="query" class="search-input" type="search" placeholder="搜尋材料、溝槽、角色標籤..." />
    </div>

    <div class="tree-body" role="tree" @click="addMenuOpen = false">
      <template v-if="store.ui.treeViewMode === 'category'">
        <template v-for="sec in categoryGroups" :key="sec.title">
          <div class="grp-hdr">{{ sec.title }}</div>
          <StructureTreeRow
            v-for="n in sec.items"
            :key="n.id"
            :node="n"
            :selected="store.ui.selectedIds.includes(n.id)"
            :depth="n.parentId ? 1 : 0"
            :swatch="swatchColor(n)"
            :tag="disambiguateTag(n)"
            :renaming="renamingId === n.id"
            :rename-draft="renameDraft"
            :drop-mode="dropTargetId === n.id ? dropMode : null"
            @update:rename-draft="renameDraft = $event"
            @select="onSelect(n, $event)"
            @start-rename="startRename(n)"
            @commit-rename="commitRename(n)"
            @cancel-rename="renamingId = null"
            @context-menu="onContextMenu(n, $event)"
            @toggle-vis="store.dispatch({ type: 'node.update', id: n.id, patch: { visible: !n.visible } })"
            @toggle-lock="store.dispatch({ type: 'node.update', id: n.id, patch: { locked: !n.locked } })"
            @drag-start="onDragStart(n, $event)"
            @drag-over="onDragOverRow(n, $event)"
            @drop-row="onDropRow(n)"
            @drag-end="draggingId = null; dropTargetId = null; dropMode = null"
          />
        </template>
      </template>

      <template v-else>
        <div v-if="draggingId" class="root-dropzone" @dragover.prevent @drop.prevent="onDropRoot">拖曳至此移出群組（根層級）</div>
        <StructureTreeRow
          v-for="{ node: n, depth } in zOrderItems"
          :key="n.id"
          :node="n"
          :selected="store.ui.selectedIds.includes(n.id)"
          :depth="depth"
          :swatch="swatchColor(n)"
          :tag="disambiguateTag(n)"
          :renaming="renamingId === n.id"
          :rename-draft="renameDraft"
          :show-fold="true"
          :drop-mode="dropTargetId === n.id ? dropMode : null"
          @update:rename-draft="renameDraft = $event"
          @select="onSelect(n, $event)"
          @start-rename="startRename(n)"
          @commit-rename="commitRename(n)"
          @cancel-rename="renamingId = null"
          @context-menu="onContextMenu(n, $event)"
          @toggle-vis="store.dispatch({ type: 'node.update', id: n.id, patch: { visible: !n.visible } })"
          @toggle-lock="store.dispatch({ type: 'node.update', id: n.id, patch: { locked: !n.locked } })"
          @toggle-fold="n.type === 'group' && store.dispatch({ type: 'node.update', id: n.id, patch: { collapsed: !n.collapsed } })"
          @drag-start="onDragStart(n, $event)"
          @drag-over="onDragOverRow(n, $event)"
          @drop-row="onDropRow(n)"
          @drag-end="draggingId = null; dropTargetId = null; dropMode = null"
        />
      </template>
    </div>
    </template>
  </aside>
</template>

<style scoped>
.tree-panel { display: flex; flex-direction: column; min-height: 0; background: var(--surface); border-right: 1px solid var(--line); overflow: hidden; z-index: 20; }
.tree-panel.collapsed { display: none; }
.tree-panel.hud { position: absolute; left: 12px; top: 12px; bottom: 66px; width: 230px; border: 1px solid var(--line-strong); border-radius: 10px; box-shadow: var(--shadow-lg); }
.panel-hdr { display: flex; align-items: center; justify-content: space-between; height: 34px; padding: 0 8px 0 10px; border-bottom: 1px solid var(--line); flex: none; }
.panel-title { font-size: 11.5px; font-weight: 700; color: var(--ink-secondary); display: inline-flex; align-items: center; gap: 6px; }
.mode-switch { display: inline-flex; gap: 3px; align-items: center; }
.ms-btn { border: none; background: transparent; color: var(--muted); font-size: 11px; font-weight: 700; padding: 3px 6px; border-radius: 5px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.ms-btn.active { background: var(--accent-soft); color: var(--accent); }
.hdr-actions { display: inline-flex; align-items: center; gap: 2px; }
.add-wrap { position: relative; }
.add-btn { font-weight: 700; color: var(--accent); }
.menu-backdrop { position: fixed; inset: 0; z-index: 240; }
.add-menu { position: fixed; width: 158px; padding: 4px; border-radius: 7px; background: var(--surface); border: 1px solid var(--line-strong); box-shadow: var(--shadow-lg); z-index: 250; display: flex; flex-direction: column; gap: 1px; }
.add-item { border: none; background: transparent; color: var(--ink); font-size: 11.5px; padding: 5px 8px; border-radius: 5px; text-align: left; cursor: pointer; }
.add-item:hover { background: var(--surface-hover); }
.count-pill { font-size: 10px; padding: 1px 6px; border-radius: 99px; background: var(--surface-subtle); color: var(--muted); }
.mini-btn { width: 22px; height: 22px; border: none; border-radius: 5px; background: transparent; color: var(--muted); font-size: 15px; cursor: pointer; display: grid; place-items: center; }
.mini-btn:hover { background: var(--surface-hover); color: var(--ink); }
.view-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding: 4px 8px 0; flex: none; }
.vtab { height: 24px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--muted); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.vtab.active { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }
.search-wrap { padding: 6px 8px; border-bottom: 1px solid var(--line); flex: none; }
.search-input { width: 100%; height: 25px; padding: 0 8px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; }
.search-input:focus { outline: none; border-color: var(--accent); background: var(--surface); }
.tree-body { flex: 1; overflow-y: auto; padding: 4px 5px; }
.grp-hdr { font-size: 10px; font-weight: 700; color: var(--muted); padding: 7px 6px 3px; letter-spacing: 0.03em; }
.root-dropzone { margin: 2px 4px 6px; padding: 5px; border: 1px dashed var(--accent); border-radius: 5px; text-align: center; font-size: 10.5px; color: var(--accent); background: var(--accent-soft); }
</style>
