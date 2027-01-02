<script setup lang="ts">
import { ref } from 'vue'
import { TEMPLATE_LIST, type TemplateKey } from '../document/templates'
import type { PublicationStyle } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

const props = defineProps<{ store: StudioStore; cloud: CloudWorkspace }>()
const emit = defineEmits<{
  (e: 'export-svg'): void
  (e: 'export-png-transparent'): void
  (e: 'export-png-2x'): void
  (e: 'export-png-3x'): void
  (e: 'export-composite'): void
  (e: 'export-pptx'): void
  (e: 'export-sprofile'): void
  (e: 'open-publish'): void
  (e: 'open-compare'): void
  (e: 'open-json-candidate'): void
  (e: 'import-file', file: File): void
  (e: 'zoom-fit'): void
}>()

const exportOpen = ref(false)

function onRename(e: Event) {
  const val = (e.target as HTMLInputElement).value
  props.store.dispatch({ type: 'doc.rename', name: val })
}

function onTemplateChange(e: Event) {
  if (props.store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要切換範例並放棄未存修改？')) {
    ;(e.target as HTMLSelectElement).value = props.store.ui.templateKey
    return
  }
  const key = (e.target as HTMLSelectElement).value as TemplateKey
  props.cloud.clearBinding()
  props.store.loadTemplate(key)
  emit('zoom-fit')
}

function setPub(preset: PublicationStyle) {
  props.store.dispatch({ type: 'style.set_publication', preset })
}

function onAutoTidy() {
  const res = props.store.dispatch({ type: 'doc.auto_tidy' })
  if (res.ok) props.store.showToast('已完成圖面整理：文字避讓與自動圖例已更新')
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
        <button
          type="button"
          class="tb-mini hub-trigger"
          title="開啟我的專案檔案庫"
          @click="cloud.openHub()"
        >⊞ 檔案庫</button>
        <input
          class="doc-input"
          type="text"
          :value="store.doc.value.name"
          aria-label="文件名稱"
          @change="onRename"
        />
        <button
          type="button"
          class="rev-pill"
          :title="cloud.state.currentRevNum ? `目前版本 v${cloud.state.currentRevNum}，點擊查看歷史或存新版 (Ctrl+Shift+S)` : '尚未歸檔，點擊或按 Ctrl+S 儲存至專案'"
          @click="cloud.openRevisions(false)"
        >
          <span class="dirty-dot" :class="{ dirty: store.isDirty.value }" />
          <span>{{ cloud.state.currentRevNum ? `v${cloud.state.currentRevNum}` : '未歸檔' }}</span>
        </button>
        <button
          type="button"
          class="tb-mini"
          :disabled="cloud.state.saveStatus === 'saving'"
          title="儲存目前工作內容 (Ctrl+S)"
          @click="cloud.saveWorking()"
        >{{ cloud.state.saveStatus === 'saving' ? '儲存中…' : '儲存' }}</button>
        <select
          class="tb-select"
          :value="store.ui.templateKey"
          aria-label="切換合成範例"
          @change="onTemplateChange"
        >
          <option v-for="t in TEMPLATE_LIST" :key="t.key" :value="t.key">{{ t.label }}</option>
        </select>
        <button
          type="button"
          class="tb-mini"
          title="開啟快速指令面板 (Ctrl+K)"
          @click="store.ui.commandPaletteOpen = true"
        >⌘K</button>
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
            title="IEEE / 論文風格：材質 Hatch 紋理"
            @click="setPub('ieee')"
          >論文風</button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.doc.value.pubStyle === 'cad' }"
            title="CAD 工程製圖風：高對比線條與中心對稱線"
            @click="setPub('cad')"
          >CAD風</button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.doc.value.pubStyle === 'monochrome' }"
            title="黑白列印風 (Monochrome)：純黑白灰階＋紋理，列印最清晰"
            @click="setPub('monochrome')"
          >黑白風</button>
        </div>
        <button
          type="button"
          class="tb-mini"
          title="依選取結構或目前畫板自動產生工程規格標線（預覽、去重、一次復原）"
          @click="store.openAutoDimPreview()"
        >📐 自動標線</button>
        <button
          type="button"
          class="tb-mini"
          title="開啟工程方案比較工作區（Step / Final / Engineering Diff / NG 追溯 / 出版）"
          @click="emit('open-compare')"
        >⇄ 比較</button>
        <button
          type="button"
          class="tb-mini"
          title="一鍵整理圖面：統一線寬字級、文字避讓與更新右側材料圖例"
          @click="onAutoTidy"
        >✨ 整理</button>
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
          <button type="button" class="tb-primary" @click.stop="exportOpen = !exportOpen">
            匯出 ▾
          </button>
          <Teleport to="body">
            <div v-if="exportOpen" class="export-backdrop" @click="exportOpen = false">
              <div class="export-menu" role="menu" @click.stop>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-svg')">
                  <strong>純淨向量 SVG</strong>
                  <span>自動剝離底圖、格線、選框與 X-Ray</span>
                </button>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-png-transparent')">
                  <strong>透明背景 PNG (2×)</strong>
                  <span>適合直接貼入彩色簡報投影片</span>
                </button>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-png-2x')">
                  <strong>白底高解析 PNG (2×)</strong>
                  <span>出版級銳利畫質，通用會議簡報</span>
                </button>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-png-3x')">
                  <strong>白底超高解析 PNG (3×)</strong>
                  <span>論文印刷與大型海報規格</span>
                </button>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-composite')">
                  <strong>多畫板並排組圖 (PNG 2×)</strong>
                  <span>將全部 {{ store.doc.value.artboards.length }} 張畫板對齊並排匯出</span>
                </button>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-pptx')">
                  <strong>原生可編輯 PowerPoint (.pptx)</strong>
                  <span>DrawingML 可編輯圖形、文字、圖例與非等比例標註</span>
                </button>
                <div class="exp-sep" />
                <button type="button" class="exp-item" @click="exportOpen = false; emit('open-publish')">
                  <strong>發布至站台公版範例…</strong>
                  <span>白名單剝離底圖與私料，先預覽再確認上架</span>
                </button>
                <button type="button" class="exp-item" @click="exportOpen = false; emit('open-json-candidate')">
                  <strong>匯入外部 AI 候選 JSON…</strong>
                  <span>無 MCP 環境備援：經共用核心驗證後以 Ghost 預覽</span>
                </button>
                <div class="exp-sep" />
                <button type="button" class="exp-item" @click="exportOpen = false; emit('export-sprofile')">
                  <strong>另存專案檔 (.sprofile)</strong>
                  <span>完整參數、個人元件與 Provenance</span>
                </button>
                <label class="exp-item">
                  <strong>開啟 / 匯入專案檔 (.sprofile / .json)</strong>
                  <span>相容 v1.0.0 與舊版 demo-v1 轉換</span>
                  <input type="file" accept=".sprofile,.json" hidden @change="onFileChange" />
                </label>
              </div>
            </div>
          </Teleport>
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
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.tb-group {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.doc-input {
  width: 102px;
  flex: 0 1 102px;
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
.hub-trigger { font-weight: 700; color: var(--ink); }
.rev-pill {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--ink-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.rev-pill:hover { border-color: var(--accent); color: var(--accent); }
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
  max-width: 124px;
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
.tb-mini {
  flex: none;
  height: 26px;
  padding: 0 7px;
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
  padding: 3px 6px;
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
.export-backdrop { position: fixed; inset: 0; z-index: 240; }
.export-menu {
  position: fixed;
  right: 12px;
  top: 44px;
  width: 256px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  box-shadow: var(--shadow-lg);
  padding: 5px;
  z-index: 250;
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
@media (max-width: 1380px) {
  .tb-bar { gap: 3px; }
  .tb-group { gap: 3px; }
  .doc-input { width: 78px; flex: 0 1 78px; font-size: 11px; }
  .tb-select { max-width: 86px; font-size: 10.5px; padding: 0 4px; }
  .tb-mini { padding: 0 5px; font-size: 10.5px; }
  .seg-btn { padding: 3px 4px; font-size: 10.5px; }
  .tb-primary { padding: 0 7px; font-size: 11px; }
}
</style>
