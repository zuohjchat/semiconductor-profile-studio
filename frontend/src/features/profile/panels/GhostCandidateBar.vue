<script setup lang="ts">
import { computed, ref } from 'vue'
import * as apiW2 from '../apiWave2'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

import StudioAi from './StudioAi.vue'
import FlowReview from './FlowReview.vue'
const ai = ref<InstanceType<typeof StudioAi>>()
const props = defineProps<{
  store: StudioStore
  cloud: CloudWorkspace
  candidate: apiW2.CandidateDetail | null
  showGhost: boolean
}>()

const emit = defineEmits<{
  (e: 'update:showGhost', val: boolean): void
  (e: 'loaded', cand: apiW2.CandidateDetail | null): void
  (e: 'focusNode', nodeId: string | null): void
}>()

const busy = ref(false)
const jsonModalOpen = ref(false)
const jsonDraft = ref('')
const reviewing = ref('')
const flow = computed(() => props.candidate?.summary?.flow)

async function reviseFlow(next: apiW2.FlowDraft) {
  const prior = props.candidate
  if (!prior || isStale.value || busy.value) return
  busy.value = true
  try {
    const candidate = await props.cloud.submitCandidate(next)
    if (!candidate || props.candidate?.id !== prior.id || isStale.value) return
    reviewing.value = ''
    emit('loaded', candidate)
    emit('update:showGhost', true)
    try {
      await apiW2.discardCandidateOnServer(prior.drawingId, prior.id)
    } catch {
      props.store.showToast('新候選已建立，舊候選清除狀態待核對', 'warn')
    }
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '請核對補值與模組授權', 'error')
  } finally {
    busy.value = false
  }
}

const isStale = computed(() => {
  if (!props.candidate) return false
  return props.store.isDirty.value || props.candidate.drawingId !== props.cloud.state.drawingId ||
    props.candidate.baseEtag !== props.cloud.state.workingEtag ||
    props.candidate.status !== 'pending'
})

const diffStats = computed(() => {
  const c = props.candidate
  if (!c) return { added: 0, modified: 0 }
  return {
    added: c.summary?.createdIds?.length ?? 0,
    modified: c.summary?.affectedIds?.length ?? 0,
  }
})

async function onAdopt() {
  const candidate = props.candidate
  if (candidate && await props.cloud.adoptCandidate(candidate) && props.candidate?.id === candidate.id) {
    emit('loaded', null)
  }
}

async function onDiscard() {
  const candidate = props.candidate
  if (!candidate || candidate.drawingId !== props.cloud.state.drawingId) return
  busy.value = true
  try {
    await apiW2.discardCandidateOnServer(candidate.drawingId, candidate.id)
    if (props.candidate?.id === candidate.id) {
      emit('loaded', null)
      props.store.showToast('已捨棄 AI 候選，原圖內容維持不變')
    }
  } catch (err) {
    if (props.candidate?.id === candidate.id) {
      props.store.showToast(err instanceof Error ? err.message : '捨棄候選失敗', 'error')
    }
  } finally {
    busy.value = false
  }
}

async function onImportJsonCandidate() {
  if (busy.value || props.candidate) return
  busy.value = true
  try {
    const parsed = JSON.parse(jsonDraft.value)
    const commands = Array.isArray(parsed) ? parsed : parsed.commands
    if (parsed.flow && commands) throw Error('請分別提交 Flow 與一般命令')
    if (!parsed.flow && (!Array.isArray(commands) || !commands.length)) {
      props.store.showToast('JSON 需包含非空 commands 陣列', 'error')
      return
    }
    const candidate = await props.cloud.submitCandidate(parsed.flow ? { ...parsed.flow, suppliedBy: 'agent' } : commands)
    if (!candidate || props.candidate) return
    emit('loaded', candidate)
    emit('update:showGhost', true)
    jsonModalOpen.value = false
    jsonDraft.value = ''
    props.store.showToast('已驗證並載入 JSON 候選 Ghost 預覽')
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : 'JSON 候選驗證失敗', 'error')
  } finally {
    busy.value = false
  }
}

defineExpose({
  openAi: () => ai.value?.launch(),
  openJsonModal: () => {
    if (props.candidate) return props.store.showToast('請先處理目前候選', 'warn')
    jsonModalOpen.value = true
  },
})
</script>

<template>
  <StudioAi ref="ai" :store="store" :cloud="cloud" :candidate="candidate" :show-ghost="showGhost"
    @loaded="emit('loaded', $event)" @preview="emit('update:showGhost', $event)" @focus-node="emit('focusNode', $event)" />
  <div v-if="candidate && !candidate.id.startsWith('studio-')" class="ghost-bar" :title="flow ? '先重建所選群組再採用' : '外部候選缺少可驗證的依賴群組，須一起採用'" role="region" aria-label="AI 候選審查列">
    <span class="gb-badge">✦ AI 候選</span>
    <button v-if="flow" class="gb-btn" type="button" @click="reviewing = candidate.id">Flow 來源與補值</button>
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
      :disabled="busy || isStale || cloud.state.candidateApplying || cloud.state.saveStatus === 'saving'"
      @click="onAdopt"
    >✓ 整批採用</button>
    <button type="button" class="gb-btn" :disabled="busy || cloud.state.candidateApplying" @click="onDiscard">✕ 捨棄</button>
  </div>

  <Teleport to="body">
    <FlowReview v-if="flow && reviewing === candidate?.id" :flow="flow" :busy="busy" :stale="isStale"
      @close="reviewing = ''" @preview="reviseFlow" @locate="reviewing = ''; emit('focusNode', $event)" />
    <div v-if="jsonModalOpen" class="jm-backdrop" @click="jsonModalOpen = false">
      <div class="jm-card" role="dialog" aria-label="匯入候選 JSON" @click.stop>
        <div class="jm-hdr">
          <strong>匯入外部 AI 候選 JSON（無 MCP 環境備援）</strong>
          <button type="button" class="gb-btn" @click="jsonModalOpen = false">✕</button>
        </div>
        <p class="jm-hint">貼上 commands 或 SiC Flow JSON。先歸檔圖面，再以 Ghost 核對來源、補值與選擇群組。</p>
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
  border-radius: 99px; background: var(--surface); border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--line-strong));
  box-shadow: var(--shadow-md); font-size: 11.5px; color: var(--ink);
}
.gb-badge { font-weight: 700; color: var(--accent); }
.gb-stat { color: var(--muted); }
.gb-stale { padding: 1px 6px; border-radius: 99px; background: var(--warning-soft); color: var(--warning); font-weight: 600; font-size: 11px; }
.gb-btn {
  height: 24px; padding: 0 9px; border-radius: 99px; border: 1px solid var(--line-strong);
  background: var(--surface-subtle); color: var(--ink); font-size: 11px; cursor: pointer;
}
.gb-btn.active { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.gb-btn.adopt { background: #059669; border-color: #059669; color: #fff; font-weight: 600; }
.gb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.jm-backdrop {
  position: fixed; inset: 0; z-index: 80; background: var(--backdrop);
  display: grid; place-items: center; padding: 16px;
}
.jm-card {
  width: min(560px, 100%); background: var(--surface); border: 1px solid var(--line-strong);
  border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; color: var(--ink);
}
.jm-hdr { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
.jm-hint { margin: 0; font-size: 11.5px; color: var(--muted); }
.jm-card textarea {
  width: 100%; border: 1px solid var(--border); border-radius: 6px; padding: 8px;
  background: var(--bg); color: var(--fg); font-family: ui-monospace, monospace; font-size: 11.5px;
}
.jm-act { display: flex; justify-content: flex-end; gap: 8px; }
</style>
