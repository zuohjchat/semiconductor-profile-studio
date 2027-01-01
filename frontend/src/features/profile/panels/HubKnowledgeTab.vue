<script setup lang="ts">
import { onMounted, ref } from 'vue'
import * as apiW2 from '../apiWave2'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

const props = defineProps<{
  tab: 'templates' | 'modules'
  store: StudioStore
  cloud: CloudWorkspace
  getThumbnail: () => string
}>()
const emit = defineEmits<{ (e: 'zoom-fit'): void; (e: 'open-publish'): void }>()

const scopeFilter = ref<'all' | 'personal' | 'site'>('all')
const templates = ref<apiW2.TemplateSummary[]>([])
const modules = ref<apiW2.ProcessModuleItem[]>([])
const loading = ref(false)
const newTplName = ref('')
const newModName = ref('')

async function refresh() {
  loading.value = true
  try {
    if (props.tab === 'templates') {
      templates.value = await apiW2.listTemplates(scopeFilter.value)
    } else {
      modules.value = await apiW2.listModules()
    }
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '無法讀取知識庫資料', 'error')
  } finally {
    loading.value = false
  }
}

onMounted(refresh)

async function saveAsPersonalTemplate() {
  const name = newTplName.value.trim() || `${props.store.doc.value.name} 範本`
  try {
    await apiW2.createTemplate({
      scope: 'personal',
      name,
      document: props.store.doc.value,
      thumbnailSvg: props.getThumbnail(),
    })
    newTplName.value = ''
    props.store.showToast(`已存為個人範本「${name}」`)
    await refresh()
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '儲存範本失敗', 'error')
  }
}

async function onCloneTemplate(t: apiW2.TemplateSummary) {
  if (props.store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要從此範本 Clone 建立新圖？')) return
  try {
    const res = await apiW2.cloneTemplate(t.id)
    props.cloud.clearBinding()
    props.store.loadDocument(res.document, true)
    props.cloud.state.hubOpen = false
    emit('zoom-fit')
    props.store.showToast(`已從「${t.name}」建立獨立副本（修改不會影響原範本）`)
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : 'Clone 範本失敗', 'error')
  }
}

async function saveSelectionAsModule() {
  const selIds = props.store.ui.selectedIds
  const nodes = selIds.length
    ? selIds.map((id) => props.store.doc.value.nodes[id]).filter(Boolean)
    : props.store.activeArtboard.value.nodeIds.map((id) => props.store.doc.value.nodes[id]).filter(Boolean)
  if (!nodes.length) {
    props.store.showToast('請先在畫布上選取或建立物件再存為共用模組', 'error')
    return
  }
  const name = newModName.value.trim() || `${nodes[0].name} 模組`
  try {
    await apiW2.createModule({
      name,
      scope: 'personal',
      nodes,
      defaults: { depth: 150, width: 100 },
      paramsSchema: {
        depth: { type: 'number', min: 40, max: 400, unit: 'um' },
        width: { type: 'number', min: 20, max: 300, unit: 'um' },
      },
    })
    newModName.value = ''
    props.store.showToast(`已建立共用 Process Module「${name}」(v1)`)
    await refresh()
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '建立模組失敗', 'error')
  }
}

function insertModule(m: apiW2.ProcessModuleItem, mode: 'pinned' | 'clone') {
  const latest = m.versions[0]
  if (!latest) return
  const res = props.store.dispatch({
    type: 'module.insert',
    moduleId: m.id,
    moduleName: m.name,
    versionNum: latest.verNum,
    mode,
    nodes: latest.nodes,
    bindings: latest.bindings,
    x: 160 + Math.round(Math.random() * 80),
    y: 120,
  })
  if (res.ok) {
    props.cloud.state.hubOpen = false
    props.store.showToast(
      mode === 'pinned'
        ? `已插入固定版模組「${m.name} v${latest.verNum}」（可局部覆寫且互不污染）`
        : `已獨立 Clone「${m.name} v${latest.verNum}」（完全獨立，無升版連動）`,
    )
  }
}

defineExpose({ refresh })
</script>

<template>
  <div class="hk-wrap">
    <div v-if="tab === 'templates'" class="hk-bar">
      <div class="hk-seg">
        <button type="button" :class="{ active: scopeFilter === 'all' }" @click="scopeFilter = 'all'; refresh()">全部</button>
        <button type="button" :class="{ active: scopeFilter === 'personal' }" @click="scopeFilter = 'personal'; refresh()">我的範本</button>
        <button type="button" :class="{ active: scopeFilter === 'site' }" @click="scopeFilter = 'site'; refresh()">站台公版範例</button>
      </div>
      <div class="hk-act">
        <input v-model="newTplName" class="hk-in" placeholder="將目前圖面存為個人範本名稱…" />
        <button type="button" class="hk-btn" @click="saveAsPersonalTemplate">存為個人範本</button>
        <button type="button" class="hk-btn primary" @click="emit('open-publish')">🌐 發布至站台公版</button>
      </div>
    </div>

    <div v-else class="hk-bar">
      <span class="hk-hint">共用模組支援「固定版引用（可局部覆寫、選擇性升版）」與「獨立 Clone」。</span>
      <div class="hk-act">
        <input v-model="newModName" class="hk-in" placeholder="將選取結構存為 Process Module 名稱…" />
        <button type="button" class="hk-btn primary" @click="saveSelectionAsModule">＋ 建立共用模組 v1</button>
      </div>
    </div>

    <div v-if="loading" class="hk-empty">讀取中…</div>

    <div v-else-if="tab === 'templates'" class="hk-grid">
      <div v-if="!templates.length" class="hk-empty">尚無範本或公版範例，可將目前圖面存為個人範本或經由白名單預覽發布為站台公版。</div>
      <article v-for="t in templates" :key="t.id" class="hk-card">
        <div class="hk-top">
          <strong>{{ t.name }}</strong>
          <span class="hk-tag" :class="t.scope">{{ t.scope === 'site' ? '站台公版' : '個人範本' }}</span>
        </div>
        <div class="hk-meta">{{ t.artboardCount }} 畫板 · {{ t.nodeCount }} 物件 {{ t.techTag ? `· ${t.techTag}` : '' }}</div>
        <p v-if="t.description" class="hk-desc">{{ t.description }}</p>
        <div class="hk-btns">
          <button type="button" class="hk-btn primary" @click="onCloneTemplate(t)">Clone 開新檔</button>
        </div>
      </article>
    </div>

    <div v-else class="hk-grid">
      <div v-if="!modules.length" class="hk-empty">尚無共用 Process Module，請於畫布選取結構後點右上角建立 v1。</div>
      <article v-for="m in modules" :key="m.id" class="hk-card">
        <div class="hk-top">
          <strong>{{ m.name }}</strong>
          <span class="hk-tag site">v{{ m.latestVerNum }}</span>
        </div>
        <div class="hk-meta">{{ m.versions.length }} 個版本 · {{ m.versions[0]?.nodes.length ?? 0 }} 物件 {{ m.techTag ? `· ${m.techTag}` : '' }}</div>
        <div class="hk-btns">
          <button type="button" class="hk-btn primary" @click="insertModule(m, 'pinned')">固定版引用</button>
          <button type="button" class="hk-btn" @click="insertModule(m, 'clone')">獨立 Clone</button>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.hk-wrap { display: flex; flex-direction: column; gap: 12px; padding: 14px; overflow-y: auto; height: 100%; }
.hk-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.hk-seg { display: inline-flex; border: 1px solid var(--border); border-radius: 7px; overflow: hidden; }
.hk-seg button { border: none; background: var(--bg); color: var(--fg); padding: 4px 10px; font-size: 11.5px; cursor: pointer; }
.hk-seg button.active { background: var(--accent); color: #fff; font-weight: 600; }
.hk-act { display: flex; align-items: center; gap: 6px; }
.hk-in { height: 28px; width: 210px; padding: 0 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--fg); font-size: 11.5px; }
.hk-btn { height: 28px; padding: 0 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--fg); font-size: 11.5px; cursor: pointer; }
.hk-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
.hk-hint { font-size: 12px; color: var(--muted); }
.hk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; }
.hk-card { border: 1px solid var(--border); border-radius: 10px; padding: 12px; background: var(--bg); display: flex; flex-direction: column; gap: 6px; }
.hk-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12.5px; }
.hk-tag { font-size: 10.5px; padding: 1px 6px; border-radius: 99px; background: var(--surface); border: 1px solid var(--border); }
.hk-tag.site { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
.hk-meta { font-size: 11px; color: var(--muted); }
.hk-desc { margin: 0; font-size: 11.5px; color: var(--muted); }
.hk-btns { display: flex; gap: 6px; margin-top: auto; padding-top: 4px; }
.hk-empty { font-size: 12px; color: var(--muted); padding: 24px 8px; text-align: center; grid-column: 1 / -1; }
</style>
