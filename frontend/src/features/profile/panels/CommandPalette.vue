<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { LIBRARY_PRESETS, type PublicationStyle } from '../materials/catalog'
import { TOOL_META, createNodeFromPreset, type StudioStore, type StudioTool } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()
const emit = defineEmits<{
  (e: 'studio-ai'): void
  (e: 'export-svg'): void
  (e: 'export-png'): void
  (e: 'zoom-fit'): void
}>()

interface PaletteItem {
  id: string
  group: string
  label: string
  hint?: string
  run: () => void
}

const query = ref('')
const activeIdx = ref(0)
const inputEl = ref<HTMLInputElement>()

const allItems = computed<PaletteItem[]>(() => {
  const items: PaletteItem[] = []
  const ab = props.store.activeArtboard.value

  items.push(
    { id: 'studio-ai', group: '工程', label: 'Studio AI · 建單站初稿或修改選取', run: () => emit('studio-ai') },
    { id: 'auto-dim', group: '工程', label: '📐 自動產生工程規格標線（預覽 / 去重 / 一次復原）', run: () => props.store.openAutoDimPreview() },
    {
      id: 'dim-layers',
      group: '工程',
      label: '切換至標線分層管理（群組開關 / 獨顯 / 批次移動）',
      run: () => { props.store.ui.leftCollapsed = false; props.store.ui.leftTab = 'dimLayers' },
    },
  )

  // Tools
  for (const [key, meta] of Object.entries(TOOL_META)) {
    items.push({
      id: `tool_${key}`,
      group: '繪圖工具',
      label: meta.label,
      hint: meta.key,
      run: () => props.store.setTool(key as StudioTool),
    })
  }

  // Publication Styles
  const styles: { id: PublicationStyle; label: string }[] = [
    { id: 'corporate', label: '切換風格：企業簡報風 (Corporate)' },
    { id: 'ieee', label: '切換風格：IEEE 論文 Hatch 紋理風' },
    { id: 'cad', label: '切換風格：CAD 工程製圖風' },
    { id: 'monochrome', label: '切換風格：黑白列印風 (Monochrome)' },
  ]
  for (const s of styles) {
    items.push({
      id: `style_${s.id}`,
      group: '出版風格',
      label: s.label,
      run: () => {
        props.store.dispatch({ type: 'style.set_publication', preset: s.id })
        props.store.showToast(s.label)
      },
    })
  }

  // Core Actions
  items.push(
    {
      id: 'act_tidy',
      group: '快速動作',
      label: '一鍵整理圖面 (Auto-Tidy)：避讓重疊文字與對齊標註',
      run: () => {
        props.store.dispatch({ type: 'doc.auto_tidy' })
        props.store.showToast('已完成圖面整理與文字避讓')
      },
    },
    {
      id: 'act_xray',
      group: '快速動作',
      label: '切換薄層透視強化 (Thin-Film X-Ray)',
      hint: 'X',
      run: () => { props.store.ui.xray = !props.store.ui.xray },
    },
    {
      id: 'act_compare',
      group: '快速動作',
      label: props.store.ui.compareMode ? '返回單畫板編輯模式' : '切換多畫板並排比較檢視',
      run: () => { props.store.ui.compareMode = !props.store.ui.compareMode },
    },
    {
      id: 'act_dup_ab',
      group: '快速動作',
      label: '複製目前畫板（建立比較方案）',
      run: () => {
        const count = props.store.doc.value.artboards.length
        props.store.dispatch({
          type: 'doc.create_artboard',
          name: `Exp ${String.fromCharCode(64 + count)}`,
          copyFromId: ab.id,
        })
      },
    },
    {
      id: 'act_new_ab',
      group: '快速動作',
      label: '新增空白畫板',
      run: () => {
        const count = props.store.doc.value.artboards.length
        props.store.dispatch({ type: 'doc.create_artboard', name: `Step ${count + 1}` })
      },
    },
    {
      id: 'act_theme',
      group: '快速動作',
      label: props.store.ui.theme === 'slate' ? '切換 Obsidian 深色介面' : '切換 Slate 淺色介面',
      run: () => props.store.setTheme(props.store.ui.theme === 'slate' ? 'obsidian' : 'slate'),
    },
    {
      id: 'act_ws',
      group: '快速動作',
      label: props.store.ui.workspace === 'dock' ? '切換方案 B：浮動 HUD 工作區' : '切換方案 A：停駐工作區',
      run: () => props.store.setWorkspace(props.store.ui.workspace === 'dock' ? 'hud' : 'dock'),
    },
    {
      id: 'act_svg',
      group: '快速動作',
      label: '匯出純淨出版級 SVG',
      run: () => emit('export-svg'),
    },
    {
      id: 'act_png',
      group: '快速動作',
      label: '匯出高解析白底 PNG (2×)',
      run: () => emit('export-png'),
    },
    {
      id: 'act_fit',
      group: '快速動作',
      label: '縮放至適合畫面 (Zoom Fit)',
      hint: '0',
      run: () => emit('zoom-fit'),
    },
  )

  // Library Presets
  for (const p of LIBRARY_PRESETS) {
    items.push({
      id: `lib_${p.id}`,
      group: '插入元件',
      label: `${p.name} — ${p.sub}`,
      run: () => {
        const node = createNodeFromPreset(p.id, ab.width * 0.45, ab.height * 0.42)
        props.store.dispatch({ type: 'node.add', node })
        props.store.showToast(`已插入「${node.name}」`)
      },
    })
  }

  // Personal Components
  for (const c of props.store.doc.value.components) {
    items.push({
      id: `my_${c.id}`,
      group: '我的收藏元件',
      label: c.name,
      run: () => {
        props.store.dispatch({ type: 'component.insert', componentId: c.id })
        props.store.showToast(`已插入個人元件「${c.name}」`)
      },
    })
  }

  return items
})

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allItems.value.slice(0, 14)
  return allItems.value
    .filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q))
    .slice(0, 18)
})

watch(
  () => props.store.ui.commandPaletteOpen,
  (open) => {
    if (open) {
      query.value = ''
      activeIdx.value = 0
      nextTick(() => inputEl.value?.focus())
    }
  },
)

watch(query, () => { activeIdx.value = 0 })

function close() {
  props.store.ui.commandPaletteOpen = false
}

function execute(item: PaletteItem) {
  close()
  item.run()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); close(); return }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIdx.value = Math.min(filtered.value.length - 1, activeIdx.value + 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIdx.value = Math.max(0, activeIdx.value - 1)
  } else if (e.key === 'Enter' && filtered.value[activeIdx.value]) {
    e.preventDefault()
    execute(filtered.value[activeIdx.value])
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.ui.commandPaletteOpen"
      class="palette-backdrop"
      role="dialog"
      aria-label="快速指令面板"
      @click="close"
    >
      <div class="palette-box" @click.stop @keydown="onKeyDown">
        <div class="palette-input-wrap">
          <span class="search-glyph">⌘</span>
          <input
            ref="inputEl"
            v-model="query"
            class="palette-input"
            type="text"
            placeholder="搜尋工具、元件、出版風格、整理圖面或匯出動作..."
          />
          <kbd class="esc-kbd">Esc</kbd>
        </div>
        <div class="palette-list">
          <button
            v-for="(item, idx) in filtered"
            :key="item.id"
            type="button"
            class="palette-item"
            :class="{ active: idx === activeIdx }"
            @mouseenter="activeIdx = idx"
            @click="execute(item)"
          >
            <span class="item-group">{{ item.group }}</span>
            <span class="item-label">{{ item.label }}</span>
            <kbd v-if="item.hint" class="item-kbd">{{ item.hint }}</kbd>
          </button>
          <div v-if="!filtered.length" class="palette-empty">找不到符合「{{ query }}」的指令或元件</div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.palette-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.35);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 12vh;
  z-index: 300;
}
.palette-box {
  width: min(520px, 92vw);
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.palette-input-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
}
.search-glyph { color: var(--accent); font-weight: 700; font-size: 14px; }
.palette-input {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  outline: none;
}
.esc-kbd, .item-kbd {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
  color: var(--muted);
  font-family: var(--font-mono);
}
.palette-list {
  max-height: 340px;
  overflow-y: auto;
  padding: 5px;
}
.palette-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}
.palette-item.active { background: var(--accent-soft); color: var(--accent); }
.item-group {
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  min-width: 72px;
  flex: none;
}
.item-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.palette-empty { padding: 18px; text-align: center; font-size: 12px; color: var(--muted); }
</style>
