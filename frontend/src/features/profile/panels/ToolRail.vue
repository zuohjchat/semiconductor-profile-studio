<script setup lang="ts">
import { ref } from 'vue'
import type { BasicShapeKind } from '../geometry/primitives'
import { BASIC_SHAPE_META, TOOL_META, type StudioStore, type StudioTool } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const shapeMenuOpen = ref(false)
const shapeMenuPos = ref({ x: 48, y: 140 })
const primaryTools: StudioTool[] = ['select', 'node', 'pan']
const createTools: StudioTool[] = ['trench', 'branch', 'layer', 'implant', 'pen', 'arrow', 'callout']
const shapeKinds: BasicShapeKind[] = ['rect', 'roundedRect', 'circle', 'ellipse', 'trapezoid', 'triangle', 'polygon', 'line']

function pickShape(kind: BasicShapeKind) {
  props.store.ui.activeShape = kind
  props.store.setTool('shape')
  shapeMenuOpen.value = false
  props.store.showToast(`已選擇「${BASIC_SHAPE_META[kind].label}」，點擊畫布放置`)
}

function onShapeBtnClick(e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const hud = props.store.ui.workspace === 'hud'
  shapeMenuPos.value = hud
    ? { x: Math.max(8, rect.left), y: Math.max(8, rect.top - 260) }
    : { x: rect.right + 6, y: Math.min(window.innerHeight - 265, rect.top) }
  if (props.store.ui.tool === 'shape') {
    shapeMenuOpen.value = !shapeMenuOpen.value
  } else {
    props.store.setTool('shape')
    shapeMenuOpen.value = true
  }
}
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
      @click="shapeMenuOpen = false; store.setTool(t)"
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

    <!-- Basic Shapes Expandable Menu -->
    <div class="shape-wrap">
      <button
        type="button"
        class="rail-btn"
        :class="{ active: store.ui.tool === 'shape' }"
        :title="`基本形狀：${BASIC_SHAPE_META[store.ui.activeShape].label} (U)`"
        @click.stop="onShapeBtnClick"
      >
        <span class="rail-glyph" aria-hidden="true">{{ BASIC_SHAPE_META[store.ui.activeShape].glyph }}</span>
        <span v-if="store.ui.showRailLabels" class="rail-short">形狀</span>
        <span v-else class="rail-key">U</span>
        <span class="sub-dot" aria-hidden="true">▾</span>
        <span class="rail-tip">基本形狀展開選單 (U)</span>
      </button>
      <Teleport to="body">
        <div v-if="shapeMenuOpen" class="shape-backdrop" @click="shapeMenuOpen = false">
          <div class="shape-menu" :style="{ left: `${shapeMenuPos.x}px`, top: `${shapeMenuPos.y}px` }" role="menu" @click.stop>
            <div class="shape-hdr">基本幾何形狀</div>
            <button
              v-for="sk in shapeKinds"
              :key="sk"
              type="button"
              class="shape-item"
              :class="{ active: store.ui.activeShape === sk }"
              @click="pickShape(sk)"
            >
              <span class="shape-g">{{ BASIC_SHAPE_META[sk].glyph }}</span>
              <span>{{ BASIC_SHAPE_META[sk].label }}</span>
            </button>
          </div>
        </div>
      </Teleport>
    </div>

    <!-- Eyedropper Tool (I) -->
    <button
      type="button"
      class="rail-btn"
      :class="{ active: store.ui.tool === 'eyedropper' }"
      title="樣式吸管工具 (I)：吸取並套用材料"
      @click="shapeMenuOpen = false; store.setTool('eyedropper')"
    >
      <span class="rail-glyph" aria-hidden="true">💧</span>
      <span v-if="store.ui.showRailLabels" class="rail-short">吸管</span>
      <span v-else class="rail-key">I</span>
      <span class="rail-tip">樣式吸管工具 (I)</span>
    </button>

    <button
      v-for="t in createTools"
      :key="t"
      type="button"
      class="rail-btn"
      :class="{ active: store.ui.tool === t }"
      :title="`${TOOL_META[t].label} (${TOOL_META[t].key})`"
      @click="shapeMenuOpen = false; store.setTool(t)"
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
      @click="shapeMenuOpen = false; store.ui.libraryOpen = !store.ui.libraryOpen"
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
  gap: 2px;
  padding: 5px 4px;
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
.shape-wrap { position: relative; }
.shape-backdrop { position: fixed; inset: 0; z-index: 240; }
.shape-menu {
  position: fixed;
  width: 172px;
  padding: 5px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: var(--shadow-lg);
  z-index: 250;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.shape-hdr {
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  padding: 3px 7px 5px;
}
.shape-item {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 27px;
  padding: 0 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--ink);
  font-size: 11.5px;
  cursor: pointer;
  text-align: left;
}
.shape-item:hover { background: var(--surface-hover); }
.shape-item.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.shape-g { width: 16px; text-align: center; font-size: 13px; }
.sub-dot {
  position: absolute;
  left: 2px;
  bottom: 0;
  font-size: 8px;
  opacity: 0.65;
}
.rail-btn {
  position: relative;
  width: 34px;
  min-height: 29px;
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
  min-height: 34px;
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
.rail-glyph { font-size: 13.5px; line-height: 1; }
.rail-short { font-size: 9px; font-weight: 600; margin-top: 1px; }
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
