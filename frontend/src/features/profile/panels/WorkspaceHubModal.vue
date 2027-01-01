<script setup lang="ts">
import { computed, ref } from 'vue'
import * as api from '../api'
import type { CloudWorkspace } from '../state/useCloudWorkspace'
import type { StudioStore } from '../state/studioStore'
import HubKnowledgeTab from './HubKnowledgeTab.vue'

const props = defineProps<{ store: StudioStore; cloud: CloudWorkspace; getThumbnail: () => string }>()
const emit = defineEmits<{ (e: 'zoom-fit'): void; (e: 'open-publish'): void }>()

const activeTab = ref<'projects' | 'templates' | 'modules' | 'search'>('projects')

const selectedProjectId = ref<string | null>(null)
const query = ref('')
const creatingProj = ref(false)
const newProjName = ref('')
const newProjTag = ref('')

const filteredDrawings = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.cloud.state.drawings.filter((d) => {
    if (selectedProjectId.value && d.projectId !== selectedProjectId.value) return false
    if (!q) return true
    return (
      d.name.toLowerCase().includes(q) ||
      d.projectName.toLowerCase().includes(q) ||
      d.techTag.toLowerCase().includes(q)
    )
  })
})

async function onSearch() {
  await props.cloud.refreshHub(selectedProjectId.value ?? undefined, query.value)
}

async function selectProject(id: string | null) {
  selectedProjectId.value = id
  await props.cloud.refreshHub(id ?? undefined, query.value)
}

async function onCreateProject() {
  const name = newProjName.value.trim()
  if (!name) return
  try {
    const p = await api.createProject(name, newProjTag.value.trim())
    newProjName.value = ''
    newProjTag.value = ''
    creatingProj.value = false
    selectedProjectId.value = p.id
    await props.cloud.refreshHub(p.id, query.value)
    props.store.showToast(`已建立專案「${p.name}」`)
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '建立專案失敗', 'error')
  }
}

async function onOpenDrawing(id: string) {
  if (await props.cloud.openDrawingById(id)) emit('zoom-fit')
}

function onNewBlank() {
  props.cloud.startNewBlank()
  emit('zoom-fit')
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso)
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  } catch { return iso.slice(0, 10) }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="cloud.state.hubOpen" class="hub-backdrop" @click="cloud.state.hubOpen = false">
      <div class="hub-card" role="dialog" aria-label="我的專案檔案庫" @click.stop>
        <header class="hub-hdr">
          <div class="hub-title-wrap">
            <span class="hub-dot" />
            <strong>檔案與知識庫</strong>
            <div class="hub-tabs" role="tablist">
              <button type="button" :class="{ active: activeTab === 'projects' }" @click="activeTab = 'projects'">我的專案 ({{ cloud.state.drawings.length }})</button>
              <button type="button" :class="{ active: activeTab === 'templates' }" @click="activeTab = 'templates'">範本與站台公版</button>
              <button type="button" :class="{ active: activeTab === 'modules' }" @click="activeTab = 'modules'">共用模組庫</button>
              <button type="button" :class="{ active: activeTab === 'search' }" @click="activeTab = 'search'">工程搜尋</button>
            </div>
          </div>
          <div class="hub-tools">
            <input
              v-if="activeTab === 'projects'"
              v-model="query"
              class="hub-search"
              type="search"
              placeholder="搜尋專案、圖名或技術標籤..."
              @keydown.enter="onSearch"
            />
            <button type="button" class="hub-btn primary" @click="onNewBlank">＋ 空白新圖</button>
            <button type="button" class="hub-btn" @click="cloud.state.hubOpen = false">✕</button>
          </div>
        </header>

        <HubKnowledgeTab
          v-if="activeTab !== 'projects'"
          :key="activeTab"
          :tab="activeTab"
          :store="store"
          :cloud="cloud"
          :get-thumbnail="getThumbnail"
          @zoom-fit="emit('zoom-fit')"
          @open-publish="cloud.state.hubOpen = false; emit('open-publish')"
        />

        <div v-else class="hub-body">
          <aside class="hub-side">
            <div class="side-hdr">
              <span>專案資料夾</span>
              <button type="button" class="mini-add" title="新增專案" @click="creatingProj = !creatingProj">＋</button>
            </div>
            <div v-if="creatingProj" class="new-proj-box">
              <input v-model="newProjName" class="hub-in" placeholder="專案名稱（如 SiC 650V）" @keydown.enter="onCreateProject" />
              <input v-model="newProjTag" class="hub-in" placeholder="技術標籤（選填，如 SiC）" @keydown.enter="onCreateProject" />
              <div class="new-proj-act">
                <button type="button" class="hub-btn" @click="creatingProj = false">取消</button>
                <button type="button" class="hub-btn primary" @click="onCreateProject">建立</button>
              </div>
            </div>
            <button
              type="button"
              class="proj-item"
              :class="{ active: selectedProjectId === null }"
              @click="selectProject(null)"
            >
              <span class="proj-name">全部圖面</span>
              <span class="proj-badge">{{ cloud.state.drawings.length }}</span>
            </button>
            <button
              v-for="p in cloud.state.projects"
              :key="p.id"
              type="button"
              class="proj-item"
              :class="{ active: selectedProjectId === p.id }"
              :title="p.name"
              @click="selectProject(p.id)"
            >
              <span class="proj-name">{{ p.name }}</span>
              <span class="proj-badge">{{ p.drawingCount }}</span>
            </button>
          </aside>

          <main class="hub-main">
            <div v-if="cloud.state.loadingHub" class="hub-empty">正在載入專案與圖面...</div>
            <div v-else-if="!filteredDrawings.length" class="hub-empty">
              <p>尚無符合條件的圖面</p>
              <button type="button" class="hub-btn primary" @click="onNewBlank">直接開啟空白畫布開始繪圖</button>
            </div>
            <div v-else class="drw-grid">
              <button
                v-for="d in filteredDrawings"
                :key="d.id"
                type="button"
                class="drw-card"
                :class="{ current: cloud.state.drawingId === d.id }"
                @click="onOpenDrawing(d.id)"
              >
                <div class="drw-thumb">
                  <div v-if="d.thumbnailSvg" class="svg-fit" v-html="d.thumbnailSvg" />
                  <span v-else class="thumb-placeholder">SVG 剖面預覽</span>
                </div>
                <div class="drw-row">
                  <strong class="drw-name" :title="d.name">{{ d.name }}</strong>
                  <span class="rev-tag">v{{ d.currentRevNum }}</span>
                </div>
                <div class="drw-meta">
                  <span class="proj-chip" :title="d.projectName">{{ d.projectName }}</span>
                  <span>{{ formatTime(d.updatedAt) }}</span>
                </div>
              </button>
            </div>
          </main>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.hub-backdrop {
  position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(3px);
  z-index: 120; display: flex; align-items: center; justify-content: center; padding: 16px;
}
.hub-card {
  width: min(980px, 95vw); height: min(640px, 88dvh); background: var(--surface);
  border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 20px 56px rgba(0, 0, 0, 0.28);
  display: flex; flex-direction: column; overflow: hidden; color: var(--ink);
}
.hub-hdr {
  height: 48px; flex: none; padding: 0 14px; border-bottom: 1px solid var(--line);
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.hub-title-wrap { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.hub-dot { width: 8px; height: 8px; border-radius: 2px; background: var(--accent); }
.hub-count { font-size: 11px; color: var(--muted); font-weight: 500; }
.hub-tools { display: flex; align-items: center; gap: 6px; }
.hub-search {
  width: 230px; height: 28px; padding: 0 9px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface-subtle); color: var(--ink); font-size: 11.5px;
}
.hub-btn {
  height: 28px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; font-weight: 600; cursor: pointer;
}
.hub-btn:hover { background: var(--surface-hover); }
.hub-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.hub-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 220px minmax(0, 1fr); }
.hub-side {
  border-right: 1px solid var(--line); background: var(--surface-subtle); padding: 8px;
  overflow-y: auto; display: flex; flex-direction: column; gap: 3px;
}
.side-hdr {
  display: flex; align-items: center; justify-content: space-between; padding: 4px 6px 6px;
  font-size: 10.5px; font-weight: 700; color: var(--muted); text-transform: uppercase;
}
.mini-add {
  width: 20px; height: 20px; border-radius: 4px; border: 1px solid var(--line);
  background: var(--surface); color: var(--ink); cursor: pointer; font-weight: 700;
}
.new-proj-box {
  padding: 7px; border-radius: 7px; border: 1px solid var(--line); background: var(--surface);
  display: flex; flex-direction: column; gap: 5px; margin-bottom: 6px;
}
.hub-in {
  height: 26px; padding: 0 7px; border-radius: 5px; border: 1px solid var(--line);
  background: var(--surface-subtle); color: var(--ink); font-size: 11px;
}
.new-proj-act { display: flex; justify-content: flex-end; gap: 5px; }
.proj-item {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  width: 100%; padding: 6px 8px; border-radius: 6px; border: none; background: transparent;
  color: var(--ink-secondary); font-size: 11.5px; text-align: left; cursor: pointer;
}
.proj-item:hover { background: var(--surface-hover); color: var(--ink); }
.proj-item.active { background: var(--accent-soft); color: var(--accent); font-weight: 700; }
.proj-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.proj-badge {
  font-size: 10px; padding: 1px 6px; border-radius: 99px; background: var(--surface);
  border: 1px solid var(--line); color: var(--muted); flex: none;
}
.hub-main { padding: 12px; overflow-y: auto; }
.hub-empty {
  height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 10px; color: var(--muted); font-size: 12.5px;
}
.drw-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; }
.drw-card {
  border: 1px solid var(--line); border-radius: 9px; padding: 8px; background: var(--surface-subtle);
  display: flex; flex-direction: column; gap: 6px; text-align: left; cursor: pointer; transition: border-color .12s;
}
.drw-card:hover { border-color: var(--accent); background: var(--surface); }
.drw-card.current { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.drw-thumb {
  height: 92px; border-radius: 6px; background: #ffffff; border: 1px solid var(--line);
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.svg-fit { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.thumb-placeholder { font-size: 10.5px; color: #94a3b8; }
.drw-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.drw-name { font-size: 12px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rev-tag {
  font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px;
  background: var(--accent-soft); color: var(--accent); flex: none;
}
.drw-meta {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  font-size: 10.5px; color: var(--muted);
}
.proj-chip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hub-tabs { display: inline-flex; gap: 4px; margin-left: 8px; }
.hub-tabs button {
  height: 26px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; cursor: pointer;
}
.hub-tabs button.active { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
</style>
