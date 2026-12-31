<script setup lang="ts">
import { ref } from 'vue'
import { TEMPLATE_LIST, type TemplateKey } from '../document/templates'
import type { PublicationStyle } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()
const emit = defineEmits<{
  (e: 'export-svg'): void
  (e: 'export-png'): void
  (e: 'export-sprofile'): void
  (e: 'import-file', file: File): void
  (e: 'zoom-fit'): void
}>()

const exportOpen = ref(false)

function onRename(e: Event) {
  const val = (e.target as HTMLInputElement).value
  props.store.dispatch({ type: 'doc.rename', name: val })
}

function onTemplateChange(e: Event) {
  const key = (e.target as HTMLSelectElement).value as TemplateKey
  props.store.loadTemplate(key)
  emit('zoom-fit')
}

function onArtboardChange(e: Event) {
  props.store.switchArtboard((e.target as HTMLSelectElement).value)
  emit('zoom-fit')
}

function onDuplicateArtboard() {
  const ab = props.store.activeArtboard.value
  const count = props.store.doc.value.artboards.length
  props.store.dispatch({
    type: 'doc.create_artboard',
    name: `Exp ${String.fromCharCode(64 + count)}`,
    copyFromId: ab.id,
  })
  props.store.showToast('已複製為新比較畫板')
}

function setPub(preset: PublicationStyle) {
  props.store.dispatch({ type: 'style.set_publication', preset })
}

function onFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) emit('import-file', file)
  ;(e.target as HTMLInputElement).value = ''
  exportOpen.value = false
}
</script>

<template>
  <Teleport to="#topbar-workbench">
    <div class="tb-bar">
      <div class="tb-group">
        <input
          class="doc-input"
          type="text"
          :value="store.doc.value.name"
          aria-label="文件名稱"
          @change="onRename"
        />
        <span
          class="dirty-dot"
          :class="{ dirty: store.isDirty.value }"
          :title="store.isDirty.value ? '有未儲存變更' : '已儲存'"
        />
        <select
          class="tb-select"
          :value="store.ui.templateKey"
          aria-label="切換合成範例"
          @change="onTemplateChange"
        >
          <option v-for="t in TEMPLATE_LIST" :key="t.key" :value="t.key">{{ t.label }}</option>
        </select>
        <select
          class="tb-select ab-select"
          :value="store.activeArtboard.value.id"
          aria-label="切換畫板"
          @change="onArtboardChange"
        >
          <option v-for="ab in store.doc.value.artboards" :key="ab.id" :value="ab.id">
            畫板：{{ ab.name }}
          </option>
        </select>
        <button type="button" class="tb-mini" title="複製目前畫板作為方案比較" @click="onDuplicateArtboard">
          +畫板
        </button>
      </div>

      <div class="tb-group">
        <div class="seg" role="group" aria-label="圖面出版風格">
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.doc.value.pubStyle === 'corporate' }"
            title="企業簡報風格：低彩度、乾淨界線"
            @click="setPub('corporate')"
          >簡報風</button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.doc.value.pubStyle === 'ieee' }"
            title="IEEE / 論文風格：材質 Hatch 紋理，黑白列印清晰"
            @click="setPub('ieee')"
          >論文風</button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.doc.value.pubStyle === 'cad' }"
            title="CAD 工程製圖風：高對比線條與中心對稱線"
            @click="setPub('cad')"
          >CAD風</button>
        </div>
      </div>

      <div class="tb-group">
        <button
          type="button"
          class="tb-icon"
          :disabled="!store.canUndo.value"
          title="復原 (Ctrl+Z)"
          @click="store.undo()"
        >↶</button>
        <button
          type="button"
          class="tb-icon"
          :disabled="!store.canRedo.value"
          title="重做 (Ctrl+Y)"
          @click="store.redo()"
        >↷</button>

        <div class="seg" role="group" aria-label="雙工作區模式切換">
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.ui.workspace === 'dock' }"
            title="方案 A：精準雙側停駐＋獨立垂直工具軌"
            @click="store.setWorkspace('dock')"
          >A · 停駐</button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.ui.workspace === 'hud' }"
            title="方案 B：畫布優先＋浮動 HUD 面板"
            @click="store.setWorkspace('hud')"
          >B · 浮動</button>
        </div>

        <button
          type="button"
          class="tb-icon"
          :title="store.ui.theme === 'slate' ? '切換 Obsidian 深色介面（不影響白底圖紙）' : '切換 Slate 淺色介面（不影響白底圖紙）'"
          @click="store.setTheme(store.ui.theme === 'slate' ? 'obsidian' : 'slate')"
        >{{ store.ui.theme === 'slate' ? '☾' : '☀' }}</button>

        <div class="export-wrap">
          <button type="button" class="tb-primary" @click="exportOpen = !exportOpen">
            匯出 ▾
          </button>
          <div v-if="exportOpen" class="export-menu" role="menu">
            <button type="button" class="exp-item" @click="exportOpen = false; emit('export-svg')">
              <strong>匯出向量 SVG</strong>
              <span>純淨無 UI 干擾，含材質紋理</span>
            </button>
            <button type="button" class="exp-item" @click="exportOpen = false; emit('export-png')">
              <strong>匯出高解析 PNG (2×)</strong>
              <span>白底高解析圖檔，適合簡報貼上</span>
            </button>
            <button type="button" class="exp-item" @click="exportOpen = false; emit('export-sprofile')">
              <strong>另存專案檔 (.sprofile)</strong>
              <span>完整參數、依附與 Provenance，可重開編輯</span>
            </button>
            <div class="exp-sep" />
            <label class="exp-item">
              <strong>匯入專案檔 (.sprofile / .json)</strong>
              <span>支援 v1.0.0 與舊版 demo-v1 轉換</span>
              <input type="file" accept=".sprofile,.json" hidden @change="onFileChange" />
            </label>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.tb-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-width: 0;
}
.tb-group {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.doc-input {
  width: 128px;
  flex: 0 1 128px;
  height: 26px;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 600;
  text-overflow: ellipsis;
}
.doc-input:hover { background: var(--surface-subtle); border-color: var(--line); }
.doc-input:focus { outline: none; background: var(--surface); border-color: var(--accent); }
.dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
  flex: none;
}
.dirty-dot.dirty { background: #f59e0b; }
.tb-select {
  height: 26px;
  line-height: 24px;
  max-width: 152px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--ink);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.ab-select { max-width: 96px; }
.tb-mini {
  flex: none;
  height: 26px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.tb-mini:hover { background: var(--surface-hover); color: var(--ink); }
.seg {
  flex: none;
  display: inline-flex;
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 2px;
  gap: 2px;
}
.seg-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  padding: 3px 7px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
}
.seg-btn:hover { color: var(--ink); }
.seg-btn.active {
  background: var(--surface);
  color: var(--accent);
  box-shadow: var(--shadow-sm);
}
.tb-icon {
  flex: none;
  width: 26px;
  height: 26px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 14px;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.tb-icon:hover:not(:disabled) { background: var(--surface-hover); color: var(--ink); }
.tb-icon:disabled { opacity: 0.35; cursor: not-allowed; }
.tb-primary {
  flex: none;
  height: 26px;
  padding: 0 9px;
  border: none;
  border-radius: 6px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.export-wrap { position: relative; }
.export-menu {
  position: absolute;
  right: 0;
  top: 32px;
  width: 230px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  box-shadow: var(--shadow-lg);
  padding: 5px;
  z-index: 60;
}
.exp-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 7px 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}
.exp-item strong { font-size: 12px; font-weight: 600; }
.exp-item span { font-size: 10.5px; color: var(--muted); }
.exp-item:hover { background: var(--surface-hover); }
.exp-sep { height: 1px; background: var(--line); margin: 4px 0; }
</style>
