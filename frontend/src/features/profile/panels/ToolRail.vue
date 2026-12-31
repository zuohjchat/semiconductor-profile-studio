<script setup lang="ts">
import { TOOL_META, type StudioStore, type StudioTool } from '../state/studioStore'

defineProps<{ store: StudioStore }>()

const primaryTools: StudioTool[] = ['select', 'node', 'pan']
const createTools: StudioTool[] = ['trench', 'branch', 'layer', 'implant', 'pen', 'arrow', 'callout']
</script>

<template>
  <nav
    class="tool-rail"
    :class="{ labeled: store.ui.showRailLabels, hud: store.ui.workspace === 'hud' }"
    aria-label="繪圖工具軌"
  >
    <button
      v-for="t in primaryTools"
      :key="t"
      type="button"
      class="rail-btn"
      :class="{ active: store.ui.tool === t }"
      :title="`${TOOL_META[t].label} (${TOOL_META[t].key})`"
      @click="store.setTool(t)"
    >
      <span class="rail-glyph" aria-hidden="true">
        <template v-if="t === 'select'">↖</template>
        <template v-else-if="t === 'node'">◈</template>
        <template v-else>✥</template>
      </span>
      <span v-if="store.ui.showRailLabels" class="rail-short">{{ TOOL_META[t].short }}</span>
      <span v-else class="rail-key">{{ TOOL_META[t].key }}</span>
      <span class="rail-tip">{{ TOOL_META[t].label }} ({{ TOOL_META[t].key }})</span>
    </button>

    <span class="rail-sep" />

    <button
      v-for="t in createTools"
      :key="t"
      type="button"
      class="rail-btn"
      :class="{ active: store.ui.tool === t }"
      :title="`${TOOL_META[t].label} (${TOOL_META[t].key})`"
      @click="store.setTool(t)"
    >
      <span class="rail-glyph" aria-hidden="true">
        <template v-if="t === 'trench'">⊔</template>
        <template v-else-if="t === 'branch'">⑂</template>
        <template v-else-if="t === 'layer'">▭</template>
        <template v-else-if="t === 'implant'">⬭</template>
        <template v-else-if="t === 'pen'">✒</template>
        <template v-else-if="t === 'arrow'">⇊</template>
        <template v-else>⟋</template>
      </span>
      <span v-if="store.ui.showRailLabels" class="rail-short">{{ TOOL_META[t].short }}</span>
      <span v-else class="rail-key">{{ TOOL_META[t].key }}</span>
      <span class="rail-tip">{{ TOOL_META[t].label }} ({{ TOOL_META[t].key }})</span>
    </button>

    <span class="rail-sep" />

    <button
      type="button"
      class="rail-btn accent"
      :class="{ active: store.ui.libraryOpen }"
      title="開啟半導體元件庫 (Shift+A)"
      @click="store.ui.libraryOpen = !store.ui.libraryOpen"
    >
      <span class="rail-glyph">＋</span>
      <span v-if="store.ui.showRailLabels" class="rail-short">元件</span>
      <span class="rail-tip">半導體元件庫 (Shift+A)</span>
    </button>

    <button
      type="button"
      class="rail-btn"
      :class="{ active: store.ui.xray }"
      title="薄層透視強化 (X)：放大顯示超薄層"
      @click="store.ui.xray = !store.ui.xray"
    >
      <span class="rail-glyph">◎</span>
      <span v-if="store.ui.showRailLabels" class="rail-short">透視</span>
      <span v-else class="rail-key">X</span>
      <span class="rail-tip">薄層透視強化 (X)</span>
    </button>

    <button
      type="button"
      class="rail-btn muted-btn"
      title="切換工具列短標籤模式"
      @click="store.ui.showRailLabels = !store.ui.showRailLabels"
    >
      <span class="rail-glyph">字</span>
      <span class="rail-tip">切換「圖示＋短標籤」模式</span>
    </button>
  </nav>
</template>

<style scoped>
.tool-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 6px 4px;
  background: var(--surface);
  border-right: 1px solid var(--line);
  z-index: 25;
}
.tool-rail.hud {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  flex-direction: row;
  padding: 5px 8px;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: var(--shadow-lg);
}
.rail-btn {
  position: relative;
  width: 34px;
  min-height: 32px;
  padding: 2px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.tool-rail.labeled .rail-btn {
  width: 38px;
  min-height: 36px;
}
.rail-btn:hover { background: var(--surface-hover); color: var(--ink); }
.rail-btn.active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: var(--accent);
}
.rail-btn.accent {
  background: var(--accent);
  color: var(--accent-ink);
}
.rail-btn.muted-btn { margin-top: auto; opacity: 0.72; }
.rail-glyph { font-size: 14px; line-height: 1; }
.rail-short { font-size: 9px; font-weight: 600; margin-top: 2px; }
.rail-key {
  position: absolute;
  right: 2px;
  bottom: 1px;
  font-size: 8px;
  font-weight: 700;
  opacity: 0.55;
  font-family: var(--font-mono);
}
.rail-sep {
  width: 22px;
  height: 1px;
  background: var(--line);
  margin: 2px 0;
}
.tool-rail.hud .rail-sep {
  width: 1px;
  height: 20px;
  margin: 0 3px;
}
.rail-tip {
  position: absolute;
  left: 44px;
  top: 50%;
  transform: translateY(-50%);
  padding: 4px 8px;
  border-radius: 5px;
  background: #0f172a;
  color: #f8fafc;
  font-size: 11px;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 100ms;
  z-index: 60;
}
.tool-rail.hud .rail-tip {
  left: 50%;
  top: -32px;
  transform: translateX(-50%);
}
.rail-btn:hover .rail-tip { opacity: 1; }
</style>
