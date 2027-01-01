<script setup lang="ts">
import { computed, ref } from 'vue'
import * as apiW2 from '../apiWave2'
import type { ProfileDocument } from '../document/types'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

const props = defineProps<{
  store: StudioStore
  cloud: CloudWorkspace
  candidate: apiW2.CandidateDetail | null
  showGhost: boolean
}>()

const emit = defineEmits<{
  (e: 'update:showGhost', val: boolean): void
  (e: 'loaded', cand: apiW2.CandidateDetail | null): void
  (e: 'adopted'): void
}>()

const busy = ref(false)
const jsonModalOpen = ref(false)
const jsonDraft = ref('')

const isStale = computed(() => {
  if (!props.candidate) return false
  if (!props.cloud.state.workingEtag) return false
  return props.candidate.baseEtag !== props.cloud.state.workingEtag
})

const diffStats = computed(() => {
  const c = props.candidate
  if (!c) return { added: 0, modified: 0 }
  return {
    added: c.summary?.createdIds?.length ?? 0,
    modified: c.summary?.affectedIds?.length ?? 0,
  }
})

function applyCandidateToStore(candDoc: ProfileDocument) {
  // Apply via real document node commands so a SINGLE Ctrl+Z undoes the entire AI adoption!
  const curDoc = props.store.doc.value
  const cmds: Parameters<StudioStore['dispatchBatch']>[0] = []
  for (const [id, candNode] of Object.entries(candDoc.nodes)) {
    const existing = curDoc.nodes[id]
    if (!existing) {
      const targetAb = candDoc.artboards.find((a) => a.nodeIds.includes(id))?.id
      cmds.push({ type: 'node.add', node: candNode, artboardId: targetAb })
    } else if (JSON.stringify(existing) !== JSON.stringify(candNode)) {
      cmds.push({ type: 'node.update', id, patch: candNode })
    }
  }
  if (!cmds.length) return { ok: true }
  return props.store.dispatchBatch(cmds, { provenance: 'ai_candidate' })
}

async function onAdopt() {
  if (!props.candidate) return
  if (isStale.value) {
    props.store.showToast('此候選的基準版本已過期，已保留目前工作內容，請重新產生候選', 'error')
    return
  }
  busy.value = true
  try {
    const res = applyCandidateToStore(props.candidate.document)
    if (!res.ok) return
    if (props.cloud.state.drawingId && props.cloud.state.workingEtag && !props.candidate.id.startsWith('local_json_')) {
      await apiW2.applyCandidateOnServer(props.cloud.state.drawingId, props.candidate.id, props.cloud.state.workingEtag)
    }
    emit('loaded', null)
    emit('adopted')
    props.store.showToast('已整批採用 AI 候選（按一次 Ctrl+Z 即可完整復原）')
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '採用候選失敗', 'error')
  } finally {
    busy.value = false
  }
}

async function onDiscard() {
  if (!props.candidate) return
  busy.value = true
  try {
    if (props.cloud.state.drawingId && !props.candidate.id.startsWith('local_json_')) {
      await apiW2.discardCandidateOnServer(props.cloud.state.drawingId, props.candidate.id)
    }
    emit('loaded', null)
    props.store.showToast('已捨棄 AI 候選，原圖內容維持不變')
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '捨棄候選失敗', 'error')
  } finally {
    busy.value = false
  }
}

async function onImportJsonCandidate() {
  try {
    const parsed = JSON.parse(jsonDraft.value)
    const commands = Array.isArray(parsed) ? parsed : parsed.commands
    if (!Array.isArray(commands) || !commands.length) {
      props.store.showToast('JSON 需包含非空 commands 陣列', 'error')
      return
    }
    if (props.cloud.state.drawingId && props.cloud.state.workingEtag) {
      const cand = await apiW2.submitCandidateCommands(props.cloud.state.drawingId, {
        baseEtag: props.cloud.state.workingEtag,
        commands,
      })
      emit('loaded', cand)
      emit('update:showGhost', true)
      jsonModalOpen.value = false
      jsonDraft.value = ''
      props.store.showToast('已驗證並載入 JSON 候選 Ghost 預覽')
    } else {
      props.store.showToast('請先將圖面歸檔至專案再匯入候選 JSON', 'error')
    }
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : 'JSON 候選驗證失敗', 'error')
  }
}

defineExpose({ openJsonModal: () => { jsonModalOpen.value = true } })
</script>

<template>
  <div v-if="candidate" class="ghost-bar" role="region" aria-label="AI 候選審查列">
    <span class="gb-badge">✦ AI 候選</span>
    <span class="gb-stat">+{{ diffStats.added }} 新增 · ~{{ diffStats.modified }} 修改</span>
    <span v-if="isStale" class="gb-stale" title="目前圖面已有更新，禁止直接覆蓋">⚠ 基準已過期</span>
    <button
      type="button"
      class="gb-btn"
      :class="{ active: showGhost }"
      @click="emit('update:showGhost', !showGhost)"
    >{{ showGhost ? '👁 預覽中' : '👁 顯示 Ghost' }}</button>
    <button
      type="button"
      class="gb-btn adopt"
      :disabled="busy || isStale"
      @click="onAdopt"
    >✓ 整批採用</button>
    <button type="button" class="gb-btn" :disabled="busy" @click="onDiscard">✕ 捨棄</button>
  </div>

  <Teleport to="body">
    <div v-if="jsonModalOpen" class="jm-backdrop" @click="jsonModalOpen = false">
      <div class="jm-card" role="dialog" aria-label="匯入候選 JSON" @click.stop>
        <div class="jm-hdr">
          <strong>匯入外部 AI 候選 JSON（無 MCP 環境備援）</strong>
          <button type="button" class="gb-btn" @click="jsonModalOpen = false">✕</button>
        </div>
        <p class="jm-hint">貼上符合 SemanticCommand[] Schema 的 JSON，系統將經由共用核心驗證並以 Ghost 預覽，絕不直接覆寫原圖。</p>
        <textarea v-model="jsonDraft" rows="8" placeholder='{"commands": [{"type": "node.add", "node": {...}}]}' />
        <div class="jm-act">
          <button type="button" class="gb-btn" @click="jsonModalOpen = false">取消</button>
          <button type="button" class="gb-btn adopt" @click="onImportJsonCandidate">驗證並預覽 Ghost</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ghost-bar {
  position: absolute; top: 44px; left: 50%; transform: translateX(-50%); z-index: 25;
  display: flex; align-items: center; gap: 8px; padding: 5px 10px;
  border-radius: 99px; background: var(--surface); border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border));
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16); font-size: 11.5px; color: var(--fg);
}
.gb-badge { font-weight: 700; color: var(--accent); }
.gb-stat { color: var(--muted); }
.gb-stale { padding: 1px 6px; border-radius: 99px; background: #fef3c7; color: #92400e; font-weight: 600; font-size: 11px; }
.gb-btn {
  height: 24px; padding: 0 9px; border-radius: 99px; border: 1px solid var(--border);
  background: var(--bg); color: var(--fg); font-size: 11px; cursor: pointer;
}
.gb-btn.active { border-color: var(--accent); color: var(--accent); }
.gb-btn.adopt { background: #059669; border-color: #059669; color: #fff; font-weight: 600; }
.gb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.jm-backdrop {
  position: fixed; inset: 0; z-index: 80; background: rgba(15, 23, 42, 0.45);
  display: grid; place-items: center; padding: 16px;
}
.jm-card {
  width: min(560px, 100%); background: var(--surface); border: 1px solid var(--border);
  border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; color: var(--fg);
}
.jm-hdr { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
.jm-hint { margin: 0; font-size: 11.5px; color: var(--muted); }
.jm-card textarea {
  width: 100%; border: 1px solid var(--border); border-radius: 6px; padding: 8px;
  background: var(--bg); color: var(--fg); font-family: ui-monospace, monospace; font-size: 11.5px;
}
.jm-act { display: flex; justify-content: flex-end; gap: 8px; }
</style>
