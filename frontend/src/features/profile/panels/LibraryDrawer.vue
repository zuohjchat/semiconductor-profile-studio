<script setup lang="ts">
import { computed, ref } from 'vue'
import { LIBRARY_PRESETS } from '../materials/catalog'
import { createNodeFromPreset, type StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()
const query = ref('')

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return LIBRARY_PRESETS
  return LIBRARY_PRESETS.filter(
    (p) => p.name.toLowerCase().includes(q) || p.sub.toLowerCase().includes(q) || p.category.includes(q),
  )
})

function insertPreset(presetId: string) {
  const ab = props.store.activeArtboard.value
  const cx = ab.width * 0.45 + Math.round((Math.random() - 0.5) * 30)
  const cy = ab.height * 0.42
  const node = createNodeFromPreset(presetId, cx, cy)
  const res = props.store.dispatch({ type: 'node.add', node })
  if (res.ok) {
    props.store.showToast(`已插入「${node.name}」`)
    props.store.ui.libraryOpen = false
  }
}
</script>

<template>
  <div
    v-if="store.ui.libraryOpen"
    class="lib-drawer"
    :class="{
      afterTree: !store.ui.leftCollapsed && store.ui.workspace === 'dock',
      afterHudTree: !store.ui.leftCollapsed && store.ui.workspace === 'hud',
    }"
    role="dialog"
    aria-label="半導體元件庫"
  >
    <div class="lib-hdr">
      <span class="lib-title">半導體元件庫 <kbd class="kbd">Shift+A</kbd></span>
      <button type="button" class="close-btn" title="關閉 (Esc)" @click="store.ui.libraryOpen = false">✕</button>
    </div>
    <div class="lib-search">
      <input
        v-model="query"
        class="search-input"
        type="search"
        placeholder="搜尋：U-Trench、Split-Gate、Branch..."
      />
    </div>
    <div class="lib-grid">
      <button
        v-for="item in filtered"
        :key="item.id"
        type="button"
        class="lib-card"
        @click="insertPreset(item.id)"
      >
        <svg viewBox="0 0 60 36" width="54" height="32" aria-hidden="true">
          <template v-if="item.icon === 'utrench'">
            <path d="M8 6H20V26Q20 31 25 31H35Q40 31 40 26V6H52" fill="none" stroke="currentColor" stroke-width="2" />
            <rect x="24" y="8" width="12" height="19" rx="2" fill="currentColor" opacity="0.25" />
          </template>
          <template v-else-if="item.icon === 'vtrench'">
            <path d="M8 6H18L30 31L42 6H52" fill="none" stroke="currentColor" stroke-width="2" />
          </template>
          <template v-else-if="item.icon === 'split'">
            <path d="M12 5H20V29Q20 32 24 32H36Q40 32 40 29V5H48" fill="none" stroke="currentColor" stroke-width="1.8" />
            <rect x="23" y="8" width="14" height="9" fill="currentColor" opacity="0.45" />
            <rect x="23" y="20" width="14" height="9" fill="currentColor" opacity="0.2" />
          </template>
          <template v-else-if="item.icon === 'stepped'">
            <path d="M10 6H18V17H23V31H37V17H42V6H50" fill="none" stroke="currentColor" stroke-width="1.8" />
          </template>
          <template v-else-if="item.icon === 'branch'">
            <path d="M14 5V32M14 16L44 28" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          </template>
          <template v-else-if="item.icon === 'layer' || item.icon === 'thin'">
            <rect x="8" :y="item.icon === 'thin' ? 15 : 10" width="44" :height="item.icon === 'thin' ? 5 : 15" rx="2" fill="currentColor" opacity="0.25" stroke="currentColor" stroke-width="1.6" />
          </template>
          <template v-else-if="item.icon === 'implant'">
            <rect x="12" y="10" width="36" height="16" rx="7" fill="currentColor" opacity="0.25" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" />
          </template>
          <template v-else-if="item.icon === 'arrow'">
            <path d="M20 7V28M20 28L16 23M20 28L24 23M40 7V28M40 28L36 23M40 28L44 23" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </template>
          <template v-else>
            <path d="M10 26L26 11H50" fill="none" stroke="currentColor" stroke-width="1.8" />
            <circle cx="10" cy="26" r="2.5" fill="currentColor" />
          </template>
        </svg>
        <span class="card-name">{{ item.name }}</span>
        <span class="card-sub">{{ item.sub }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.lib-drawer {
  position: absolute;
  left: 52px;
  top: 10px;
  bottom: 10px;
  width: 280px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  z-index: 45;
  overflow: hidden;
}
.lib-drawer.afterTree { left: 282px; }
.lib-drawer.afterHudTree { left: 252px; bottom: 66px; }
.lib-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 10px;
  border-bottom: 1px solid var(--line);
}
.lib-title { font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
.kbd {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--muted);
  font-family: var(--font-mono);
}
.close-btn {
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.close-btn:hover { background: var(--surface-hover); color: var(--ink); }
.lib-search { padding: 8px; border-bottom: 1px solid var(--line); }
.search-input {
  width: 100%;
  height: 27px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--ink);
  font-size: 11.5px;
}
.lib-grid {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  align-content: start;
}
.lib-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 6px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface-subtle);
  color: var(--ink);
  cursor: pointer;
  text-align: center;
}
.lib-card:hover { border-color: var(--accent); background: var(--accent-soft); }
.card-name { font-size: 11.5px; font-weight: 600; }
.card-sub { font-size: 10px; color: var(--muted); }
</style>
