<script setup lang="ts">
import { ref, watch } from 'vue'
import * as apiW2 from '../apiWave2'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

const props = defineProps<{ open: boolean; store: StudioStore; cloud: CloudWorkspace; getThumbnail: () => string }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'published'): void }>()

const publicName = ref('')
const techTag = ref('')
const description = ref('')
const selectedAbIds = ref<string[]>([])
const preview = ref<apiW2.PublishPreviewResult | null>(null)
const loading = ref(false)
const publishing = ref(false)

watch(
  () => props.open,
  async (val) => {
    if (!val) return
    publicName.value = props.store.doc.value.name
    selectedAbIds.value = [props.store.activeArtboard.value.id]
    await runPreview()
  },
)

async function runPreview() {
  loading.value = true
  try {
    preview.value = await apiW2.previewPublicPublish({
      drawingId: props.cloud.state.drawingId ?? undefined,
      document: props.store.doc.value,
      artboardIds: selectedAbIds.value,
      publicName: publicName.value || props.store.doc.value.name,
    })
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '產生發布預覽失敗', 'error')
  } finally {
    loading.value = false
  }
}

async function confirmPublish() {
  if (!preview.value) return
  publishing.value = true
  try {
    await apiW2.createTemplate({
      scope: 'site',
      name: publicName.value.trim() || props.store.doc.value.name,
      description: description.value.trim(),
      techTag: techTag.value.trim(),
      drawingId: props.cloud.state.drawingId ?? undefined,
      document: props.store.doc.value,
      artboardIds: selectedAbIds.value,
      thumbnailSvg: props.getThumbnail(),
      expectedPreviewHash: preview.value.previewHash,
    })
    props.store.showToast('已以白名單潔淨副本發布至「站台公版範例」')
    emit('published')
    emit('close')
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '發布公版失敗', 'error')
  } finally {
    publishing.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="pub-backdrop" @click="emit('close')">
      <div class="pub-card" role="dialog" aria-label="站台公版發布預覽" @click.stop>
        <header class="pub-hdr">
          <strong>發布至站台公版範例（接收者實際內容預覽）</strong>
          <button type="button" class="p-btn" @click="emit('close')">✕</button>
        </header>

        <div class="pub-form">
          <input v-model="publicName" placeholder="公開範例名稱" @change="runPreview" />
          <input v-model="techTag" placeholder="技術標籤（如 SiC / GaN）" />
          <input v-model="description" placeholder="簡短說明（選填）" />
        </div>

        <div class="pub-abs">
          <span class="pub-lbl">選取要發布的畫板：</span>
          <label v-for="ab in store.doc.value.artboards" :key="ab.id" class="ab-chk">
            <input v-model="selectedAbIds" type="checkbox" :value="ab.id" @change="runPreview" />
            <span>{{ ab.name }}</span>
          </label>
        </div>

        <div v-if="loading" class="pub-empty">正在以白名單重建潔淨副本並掃描機敏文字…</div>
        <div v-else-if="preview" class="pub-preview">
          <div class="pub-sum">
            接收者將取得：<strong>{{ preview.summary.artboardCount }}</strong> 張畫板 ·
            <strong>{{ preview.summary.nodeCount }}</strong> 個可見物件（獨立副本，不連回您的專案）
          </div>

          <div v-if="preview.removedItems.length" class="pub-box ok-box">
            <div class="box-title">✓ 已自動剝離之私人內容（共 {{ preview.removedItems.length }} 項）</div>
            <ul>
              <li v-for="(item, idx) in preview.removedItems" :key="idx">{{ item }}</li>
            </ul>
          </div>

          <div v-if="preview.reviewWarnings.length" class="pub-box warn-box">
            <div class="box-title">⚠ 請發布前人工確認以下可見文字（共 {{ preview.reviewWarnings.length }} 項）</div>
            <ul>
              <li v-for="(w, idx) in preview.reviewWarnings" :key="idx">
                <strong>{{ w.location }}</strong>（{{ w.reason }}）：{{ w.excerpt }}
              </li>
            </ul>
          </div>
        </div>

        <footer class="pub-act">
          <button type="button" class="p-btn" @click="emit('close')">取消（不動原圖）</button>
          <button type="button" class="p-btn primary" :disabled="loading || publishing || !preview" @click="confirmPublish">
            {{ publishing ? '發布中…' : '確認發布潔淨公版' }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.pub-backdrop { position: fixed; inset: 0; z-index: 85; background: rgba(15, 23, 42, 0.5); display: grid; place-items: center; padding: 16px; }
.pub-card {
  width: min(620px, 100%); max-height: 86vh; overflow-y: auto; background: var(--surface);
  border: 1px solid var(--border); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 12px; color: var(--fg);
}
.pub-hdr { display: flex; align-items: center; justify-content: space-between; font-size: 13.5px; }
.pub-form { display: grid; grid-template-columns: 1.4fr 0.8fr 1.2fr; gap: 8px; }
.pub-form input { height: 30px; padding: 0 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--fg); font-size: 12px; }
.pub-abs { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 12px; }
.pub-lbl { color: var(--muted); }
.ab-chk { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.pub-sum { font-size: 12px; padding: 8px 10px; border-radius: 8px; background: var(--bg); border: 1px solid var(--border); }
.pub-box { padding: 8px 10px; border-radius: 8px; font-size: 11.5px; }
.pub-box ul { margin: 4px 0 0; padding-left: 18px; }
.ok-box { background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.35); }
.warn-box { background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.45); }
.box-title { font-weight: 700; margin-bottom: 2px; }
.pub-empty { font-size: 12px; color: var(--muted); padding: 12px 0; }
.pub-act { display: flex; justify-content: flex-end; gap: 8px; }
.p-btn { height: 30px; padding: 0 12px; border-radius: 6px; border: 1px solid var(--border); background: var(--bg); color: var(--fg); font-size: 12px; cursor: pointer; }
.p-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
</style>
