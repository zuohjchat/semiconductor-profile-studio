<script setup lang="ts">
import { TOOL_META, type StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

defineProps<{ store: StudioStore; timeline: ProcessTimelineState }>()
const emit = defineEmits<{
  (e: 'zoom-in'): void
  (e: 'zoom-out'): void
  (e: 'zoom-fit'): void
}>()

function scaleLabel(mode: string) {
  if (mode === 'calibrated') return '比例：等比例校正 (μm)'
  if (mode === 'engineering_schematic') return '比例：工程示意（非等比例）'
  return '比例：示意模式 (Schematic)'
}
</script>

<template>
  <footer class="statusbar">
    <div class="sb-side">
      <span>工具：{{ TOOL_META[store.ui.tool].label }} ({{ TOOL_META[store.ui.tool].key }})</span>
      <span class="sb-sep">·</span>
      <span class="mono">X: {{ Math.round(store.ui.cursorWorld.x) }}, Y: {{ Math.round(store.ui.cursorWorld.y) }}</span>
      <span class="sb-sep">·</span>
      <span>{{ scaleLabel(store.activeArtboard.value.scaleMode) }}</span>
      <span class="sb-sep">·</span>
      <template v-if="!timeline.hasFlow.value">
        <button type="button" class="sb-btn" title="由目前畫板建立製程站序時間軸" @click="timeline.initFlowFromCurrentDoc()">＋ 製程時間軸</button>
        <button type="button" class="sb-btn" title="載入 20 站 SiC 範例（含 200→170 nm 跨層檢查）" @click="timeline.load20StepDemo()">20站範例</button>
        <button type="button" class="sb-btn" title="載入 356 站合成 Fab Flow 效能驗證" @click="timeline.load356StepDemo()">356站範例</button>
      </template>
      <template v-else>
        <button
          type="button"
          class="sb-btn"
          :class="{ 'sb-ng': timeline.designChecks.value.ngCount > 0 }"
          @click="timeline.dockExpanded.value = !timeline.dockExpanded.value"
        >
          {{ timeline.designChecks.value.ngCount > 0 ? `🔴 NG ${timeline.designChecks.value.ngCount}` : `📅 ${timeline.flow.value?.steps.length ?? 0} 站` }}
        </button>
      </template>
    </div>
    <div class="sb-side">
      <label class="sb-chk"><input v-model="store.ui.snap" type="checkbox" /> 智慧吸附</label>
      <label class="sb-chk"><input v-model="store.ui.showGrid" type="checkbox" /> 格線</label>
      <label class="sb-chk"><input v-model="store.ui.showLegend" type="checkbox" /> 自動圖例</label>
      <span class="sb-sep">·</span>
      <button type="button" class="sb-btn" title="縮小" @click="emit('zoom-out')">−</button>
      <span class="mono zoom-txt">{{ Math.round(store.ui.view.scale * 100) }}%</span>
      <button type="button" class="sb-btn" title="放大" @click="emit('zoom-in')">+</button>
      <button type="button" class="sb-btn" title="適合畫面 (0)" @click="emit('zoom-fit')">適合畫面</button>
    </div>
  </footer>
</template>

<style scoped>
.statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 26px;
  padding: 0 12px;
  background: var(--surface);
  border-top: 1px solid var(--line);
  font-size: 11px;
  color: var(--muted);
  z-index: 25;
}
.sb-side { display: flex; align-items: center; gap: 8px; }
.sb-sep { opacity: 0.4; }
.sb-chk { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.sb-btn {
  height: 19px;
  padding: 0 6px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  font-size: 11px;
  cursor: pointer;
}
.sb-btn:hover { background: var(--surface-hover); color: var(--ink); }
.sb-btn.sb-ng { border-color: rgba(220, 38, 38, 0.55); color: #dc2626; font-weight: 700; }
.mono { font-family: var(--font-mono); }
.zoom-txt { min-width: 38px; text-align: center; color: var(--ink); font-weight: 600; }
</style>
