<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import type { ProfileNode } from '../document/types'
import type { ZOrderDirection } from '../commands/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const menu = computed(() => props.store.ui.contextMenu)
const selectedNodes = computed<ProfileNode[]>(() =>
  props.store.ui.selectedIds
    .map((id) => props.store.doc.value.nodes[id])
    .filter((n): n is ProfileNode => Boolean(n)),
)
const single = computed(() => (selectedNodes.value.length === 1 ? selectedNodes.value[0] : null))
const canConvertToPath = computed(() => {
  const n = single.value
  return Boolean(n && (n.type === 'trench' || n.type === 'branch' || n.type === 'layer' || n.type === 'implant'))
})

const posStyle = computed(() => {
  const x = Math.min(menu.value.x, window.innerWidth - 210)
  const y = Math.min(menu.value.y, window.innerHeight - 310)
  return { left: `${Math.max(8, x)}px`, top: `${Math.max(8, y)}px` }
})

function close() {
  props.store.ui.contextMenu.open = false
}

function doDuplicate() {
  if (!props.store.ui.selectedIds.length) return
  props.store.dispatch({ type: 'node.duplicate', ids: [...props.store.ui.selectedIds] })
  close()
}

function doGroup() {
  const res = props.store.dispatch({ type: 'node.group', ids: [...props.store.ui.selectedIds] })
  if (res.ok) props.store.showToast('已建立群組')
  close()
}

function doUngroup() {
  if (!single.value || single.value.type !== 'group') return
  const res = props.store.dispatch({ type: 'node.ungroup', groupId: single.value.id })
  if (res.ok) props.store.showToast('已解散群組')
  close()
}

function doUnparent() {
  if (!single.value?.parentId) return
  const res = props.store.dispatch({ type: 'node.set_parent', id: single.value.id, parentId: null })
  if (res.ok) props.store.showToast(`已將「${single.value.name}」移出群組`)
  close()
}

function doZOrder(direction: ZOrderDirection) {
  if (!props.store.ui.selectedIds.length) return
  props.store.dispatch({ type: 'node.z_order', ids: [...props.store.ui.selectedIds], direction })
  close()
}

function doConvert() {
  if (!single.value) return
  const res = props.store.dispatch({ type: 'node.convert_to_path', id: single.value.id })
  if (res.ok) props.store.showToast('已轉為自由路徑（Ctrl+Z 可復原）')
  close()
}

function doSaveComponent() {
  if (!props.store.ui.selectedIds.length) return
  const defaultName = single.value ? `${single.value.name} 元件` : `自訂元件 (${selectedNodes.value.length})`
  const res = props.store.dispatch({
    type: 'component.save',
    name: defaultName,
    ids: [...props.store.ui.selectedIds],
  })
  if (res.ok) props.store.showToast(`已存為個人元件「${defaultName}」（元件庫 → 我的收藏）`)
  close()
}

function doDelete() {
  if (!props.store.ui.selectedIds.length) return
  props.store.dispatch({ type: 'node.delete', ids: [...props.store.ui.selectedIds] })
  close()
}

function onWindowClick() {
  if (menu.value.open) close()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && menu.value.open) close()
}

onMounted(() => {
  window.addEventListener('click', onWindowClick)
  window.addEventListener('keydown', onKeyDown)
})
onUnmounted(() => {
  window.removeEventListener('click', onWindowClick)
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="menu.open && selectedNodes.length"
      class="ctx-menu"
      :style="posStyle"
      role="menu"
      @click.stop
      @contextmenu.prevent
    >
      <button type="button" class="ctx-item" @click="doDuplicate">
        <span>複製</span><kbd>Ctrl+D</kbd>
      </button>
      <button v-if="selectedNodes.length >= 2" type="button" class="ctx-item" @click="doGroup">
        <span>建立群組</span><kbd>Group</kbd>
      </button>
      <button v-if="single?.type === 'group'" type="button" class="ctx-item" @click="doUngroup">
        <span>解散群組</span>
      </button>
      <button v-if="single?.parentId" type="button" class="ctx-item" @click="doUnparent">
        <span>移出所屬群組</span>
      </button>
      <div class="ctx-sep" />
      <button type="button" class="ctx-item" @click="doZOrder('up')"><span>上移一層</span></button>
      <button type="button" class="ctx-item" @click="doZOrder('down')"><span>下移一層</span></button>
      <button type="button" class="ctx-item" @click="doZOrder('top')"><span>置頂 (最上層)</span></button>
      <button type="button" class="ctx-item" @click="doZOrder('bottom')"><span>置底 (最底層)</span></button>
      <div class="ctx-sep" />
      <button v-if="canConvertToPath" type="button" class="ctx-item" @click="doConvert">
        <span>轉為自由路徑</span>
      </button>
      <button type="button" class="ctx-item" @click="doSaveComponent">
        <span>存為個人元件</span>
      </button>
      <div class="ctx-sep" />
      <button type="button" class="ctx-item danger" @click="doDelete">
        <span>刪除</span><kbd>Del</kbd>
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.ctx-menu {
  position: fixed;
  width: 196px;
  padding: 4px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: var(--shadow-lg);
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.ctx-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 28px;
  padding: 0 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}
.ctx-item:hover { background: var(--surface-hover); }
.ctx-item.danger { color: #dc2626; }
.ctx-item.danger:hover { background: rgba(220, 38, 38, 0.1); }
.ctx-item kbd {
  font-size: 10px;
  color: var(--muted);
  font-family: var(--font-mono);
}
.ctx-sep { height: 1px; background: var(--line); margin: 3px 4px; }
</style>
