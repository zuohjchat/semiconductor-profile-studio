<script setup lang="ts">
import { ref, watch } from 'vue'
import * as api from '../api'
import type { CloudWorkspace } from '../state/useCloudWorkspace'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore; cloud: CloudWorkspace }>()
const emit = defineEmits<{ (e: 'export-sprofile'): void }>()

const selectedProjId = ref('')
const newProjName = ref('')
const drawingName = ref('')
const initialNote = ref('')
const busy = ref(false)

watch(
  () => props.cloud.state.saveAsOpen,
  (open) => {
    if (!open) return
    drawingName.value = props.store.doc.value.name || 'Untitled_Profile'
    initialNote.value = ''
    selectedProjId.value = props.cloud.state.projectId || props.cloud.state.projects[0]?.id || '__new__'
    newProjName.value = ''
  },
)

async function onSubmitSaveAs() {
  if (busy.value) return
  busy.value = true
  try {
    let projId = selectedProjId.value
    if (!projId || projId === '__new__') {
      const pname = newProjName.value.trim() || '我的剖面專案'
      const created = await api.createProject(pname)
      projId = created.id
    }
    const dname = drawingName.value.trim() || 'Untitled_Profile'
    await props.cloud.saveAsNewDrawing(projId, dname, initialNote.value.trim())
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '儲存失敗', 'error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <!-- First Save / Save Copy Dialog -->
    <div v-if="cloud.state.saveAsOpen" class="sm-backdrop" @click="cloud.state.saveAsOpen = false">
      <div class="sm-card" role="dialog" aria-label="歸檔儲存至專案" @click.stop>
        <header class="sm-hdr">
          <strong>儲存至我的專案</strong>
          <button type="button" class="sm-btn" @click="cloud.state.saveAsOpen = false">✕</button>
        </header>
        <div class="sm-body">
          <label class="sm-field">
            <span>歸檔專案</span>
            <select v-model="selectedProjId" class="sm-in">
              <option v-for="p in cloud.state.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              <option value="__new__">＋ 建立新專案...</option>
            </select>
          </label>
          <label v-if="selectedProjId === '__new__'" class="sm-field">
            <span>新專案名稱</span>
            <input v-model="newProjName" class="sm-in" placeholder="例如：SiC 650V DTMOS Gen3" />
          </label>
          <label class="sm-field">
            <span>圖面名稱</span>
            <input v-model="drawingName" class="sm-in" @keydown.enter="onSubmitSaveAs" />
          </label>
          <label class="sm-field">
            <span>版本備註（選填）</span>
            <input v-model="initialNote" class="sm-in" placeholder="例如：初稿 v1" @keydown.enter="onSubmitSaveAs" />
          </label>
        </div>
        <footer class="sm-ftr">
          <button type="button" class="sm-btn" @click="emit('export-sprofile')">下載本機 .sprofile 備援</button>
          <div class="sm-ftr-r">
            <button type="button" class="sm-btn" @click="cloud.state.saveAsOpen = false">取消</button>
            <button type="button" class="sm-btn primary" :disabled="busy" @click="onSubmitSaveAs">確認儲存</button>
          </div>
        </footer>
      </div>
    </div>

    <!-- 409 Dual-Tab Version Conflict Dialog -->
    <div v-if="cloud.state.conflict.open" class="sm-backdrop">
      <div class="sm-card" role="alertdialog" aria-label="版本衝突保護">
        <header class="sm-hdr">
          <strong>偵測到版本衝突（已保護雙方修改）</strong>
        </header>
        <div class="sm-body">
          <p class="conflict-msg">{{ cloud.state.conflict.detail }}</p>
          <p v-if="cloud.state.conflict.serverDrawing" class="conflict-sub">
            伺服器最新狀態：<strong>{{ cloud.state.conflict.serverDrawing.name }}</strong> ·
            v{{ cloud.state.conflict.serverDrawing.currentRevNum }}（更新於
            {{ new Date(cloud.state.conflict.serverDrawing.updatedAt).toLocaleTimeString('zh-TW', { hour12: false }) }}）
          </p>
        </div>
        <footer class="sm-ftr">
          <button type="button" class="sm-btn" @click="emit('export-sprofile')">下載本機備份</button>
          <div class="sm-ftr-r">
            <button type="button" class="sm-btn" @click="cloud.resolveConflictSaveCopy">另存為新圖副本</button>
            <button type="button" class="sm-btn primary" @click="cloud.resolveConflictLoadLatest">載入伺服器最新版</button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.sm-backdrop {
  position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(3px);
  z-index: 130; display: flex; align-items: center; justify-content: center; padding: 16px;
}
.sm-card {
  width: min(440px, 94vw); background: var(--surface); border: 1px solid var(--line);
  border-radius: 12px; box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28); color: var(--ink); overflow: hidden;
}
.sm-hdr {
  padding: 11px 14px; border-bottom: 1px solid var(--line);
  display: flex; align-items: center; justify-content: space-between; font-size: 13px;
}
.sm-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.sm-field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; font-weight: 600; color: var(--ink-secondary); }
.sm-in {
  height: 30px; padding: 0 9px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface-subtle); color: var(--ink); font-size: 12px;
}
.conflict-msg { font-size: 12.5px; line-height: 1.5; color: var(--ink); }
.conflict-sub { font-size: 11.5px; color: var(--muted); padding: 8px 10px; border-radius: 6px; background: var(--surface-subtle); }
.sm-ftr {
  padding: 10px 14px; border-top: 1px solid var(--line); background: var(--surface-subtle);
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.sm-ftr-r { display: flex; gap: 6px; }
.sm-btn {
  height: 28px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface); color: var(--ink); font-size: 11.5px; font-weight: 600; cursor: pointer;
}
.sm-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
</style>
