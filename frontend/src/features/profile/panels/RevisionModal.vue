<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

const props = defineProps<{ cloud: CloudWorkspace }>()
const emit = defineEmits<{ (e: 'zoom-fit'): void }>()

const noteInput = ref('')
const noteRef = ref<HTMLInputElement>()
const busy = ref(false)

watch(
  () => props.cloud.state.revisionOpen,
  (open) => {
    if (open && props.cloud.state.focusNewRev) {
      nextTick(() => noteRef.value?.focus())
    }
  },
)

async function onCreateRev() {
  if (busy.value) return
  busy.value = true
  try {
    if (await props.cloud.commitNewRevision(noteInput.value.trim())) {
      noteInput.value = ''
    }
  } finally {
    busy.value = false
  }
}

async function onRestore(revNum: number) {
  if (busy.value) return
  busy.value = true
  try {
    if (await props.cloud.restoreFromRevision(revNum)) emit('zoom-fit')
  } finally {
    busy.value = false
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('zh-TW', { hour12: false })
  } catch { return iso }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="cloud.state.revisionOpen" class="rev-backdrop" @click="cloud.state.revisionOpen = false">
      <div class="rev-card" role="dialog" aria-label="版本歷史與安全回溯" @click.stop>
        <header class="rev-hdr">
          <div>
            <strong>版本歷史與安全回溯</strong>
            <span class="rev-sub">目前版本：v{{ cloud.state.currentRevNum }}（回溯會以舊快照建立新版，絕不改寫歷史）</span>
          </div>
          <button type="button" class="rev-btn" @click="cloud.state.revisionOpen = false">✕</button>
        </header>

        <div class="new-rev-bar">
          <input
            ref="noteRef"
            v-model="noteInput"
            class="rev-in"
            placeholder="輸入新版本備註（可留白，如：調整溝槽深度至 1.8 μm）..."
            @keydown.enter="onCreateRev"
          />
          <button type="button" class="rev-btn primary" :disabled="busy" @click="onCreateRev">
            ＋ 存為新版 v{{ (cloud.state.currentRevNum ?? 1) + 1 }} (Ctrl+Shift+S)
          </button>
        </div>

        <div class="rev-body">
          <aside class="rev-list">
            <div v-if="cloud.state.loadingRev" class="rev-empty">載入中...</div>
            <button
              v-for="r in cloud.state.revisions"
              :key="r.id"
              type="button"
              class="rev-item"
              :class="{ active: cloud.state.previewRev?.revNum === r.revNum }"
              @click="cloud.selectPreviewRevision(r.revNum)"
            >
              <div class="rev-item-top">
                <strong>v{{ r.revNum }}</strong>
                <span v-if="r.revNum === cloud.state.currentRevNum" class="cur-pill">目前</span>
              </div>
              <div class="rev-note">{{ r.note || '（無備註）' }}</div>
              <div class="rev-time">{{ formatTime(r.createdAt) }}</div>
            </button>
          </aside>

          <main class="rev-preview">
            <template v-if="cloud.state.previewRev">
              <div class="prev-hdr">
                <div>
                  <strong>快照預覽：v{{ cloud.state.previewRev.revNum }}</strong>
                  <span class="rev-sub">
                    {{ cloud.state.previewRev.document.artboards.length }} 畫板 ·
                    {{ Object.keys(cloud.state.previewRev.document.nodes).length }} 物件 ·
                    風格 {{ cloud.state.previewRev.document.pubStyle }}
                  </span>
                </div>
                <button
                  v-if="cloud.state.previewRev.revNum !== cloud.state.currentRevNum"
                  type="button"
                  class="rev-btn primary"
                  :disabled="busy"
                  @click="onRestore(cloud.state.previewRev.revNum)"
                >
                  ↺ 以 v{{ cloud.state.previewRev.revNum }} 建立新版 v{{ (cloud.state.currentRevNum ?? 1) + 1 }}
                </button>
              </div>
              <div class="prev-thumb">
                <div v-if="cloud.state.previewRev.thumbnailSvg" class="svg-fit" v-html="cloud.state.previewRev.thumbnailSvg" />
                <div v-else class="rev-empty">此快照未附縮圖，仍可完整還原全部向量節點與畫板</div>
              </div>
              <div class="prev-meta">
                <div><strong>備註：</strong>{{ cloud.state.previewRev.note || '（無）' }}</div>
                <div><strong>建立時間：</strong>{{ formatTime(cloud.state.previewRev.createdAt) }}</div>
                <div><strong>包含畫板：</strong>{{ cloud.state.previewRev.document.artboards.map((a) => a.name).join('、') }}</div>
              </div>
            </template>
            <div v-else class="rev-empty">請點選左側版本檢視快照內容</div>
          </main>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.rev-backdrop {
  position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(3px);
  z-index: 125; display: flex; align-items: center; justify-content: center; padding: 16px;
}
.rev-card {
  width: min(780px, 94vw); height: min(520px, 85dvh); background: var(--surface);
  border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 20px 56px rgba(0, 0, 0, 0.28);
  display: flex; flex-direction: column; overflow: hidden; color: var(--ink);
}
.rev-hdr {
  padding: 10px 14px; border-bottom: 1px solid var(--line);
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.rev-sub { display: block; font-size: 11px; color: var(--muted); margin-top: 2px; }
.new-rev-bar {
  padding: 9px 14px; border-bottom: 1px solid var(--line); background: var(--surface-subtle);
  display: flex; align-items: center; gap: 8px;
}
.rev-in {
  flex: 1; height: 28px; padding: 0 9px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface); color: var(--ink); font-size: 11.5px;
}
.rev-btn {
  height: 28px; padding: 0 11px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; font-weight: 600; cursor: pointer;
}
.rev-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.rev-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 230px minmax(0, 1fr); }
.rev-list {
  border-right: 1px solid var(--line); overflow-y: auto; padding: 8px;
  display: flex; flex-direction: column; gap: 5px;
}
.rev-item {
  width: 100%; text-align: left; padding: 8px 9px; border-radius: 7px; border: 1px solid var(--line);
  background: var(--surface-subtle); cursor: pointer; color: var(--ink);
}
.rev-item.active { border-color: var(--accent); background: var(--accent-soft); }
.rev-item-top { display: flex; align-items: center; justify-content: space-between; font-size: 12px; }
.cur-pill {
  font-size: 9.5px; padding: 1px 6px; border-radius: 99px; background: var(--accent); color: #fff;
}
.rev-note { font-size: 11px; color: var(--ink-secondary); margin-top: 3px; word-break: break-word; }
.rev-time { font-size: 10px; color: var(--muted); margin-top: 3px; }
.rev-preview { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; overflow-y: auto; }
.prev-hdr { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.prev-thumb {
  flex: 1; min-height: 180px; border-radius: 8px; background: #ffffff; border: 1px solid var(--line);
  display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 8px;
}
.svg-fit { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.prev-meta {
  font-size: 11.5px; color: var(--ink-secondary); display: flex; flex-direction: column; gap: 4px;
  padding: 8px 10px; border-radius: 7px; background: var(--surface-subtle); border: 1px solid var(--line);
}
.rev-empty { color: var(--muted); font-size: 12px; text-align: center; padding: 20px; }
</style>
