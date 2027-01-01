<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { revision } from '../../../shared/workspace'
import * as api from '../api'
import { compileAi } from '../commands/ai'
import { deepClone } from '../commands/bus'
import { contentKey, replay, type ReviewGroup } from '../state/aiReplay'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'

interface Card {
  kind: 'module' | 'drawing' | 'template'
  id: string
  name: string
  version: number
  etag?: string
  reasons: string[]
  conditions: string[]
  parameters: string[]
  dependencies: string[]
  missing: string[]
  locations: string[]
}
interface Answer { requestId: string; operations: unknown; clarification?: string }
const props = defineProps<{store: StudioStore; cloud: CloudWorkspace; candidate: api.CandidateDetail | null}>()
const emit = defineEmits<{loaded: [api.CandidateDetail | null]; preview: [boolean]}>()
const { store, cloud } = props
const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const input = ref<HTMLInputElement>()
const prompt = ref('')
const query = ref('')
const cards = ref<Card[]>([])
const source = ref<Card>()
const detail = ref('')
const message = ref('')
const phase = ref<'idle'|'search'|'waiting'|'review'|'applying'|'stale'|'error'|'clarify'>('idle')
const busy = computed(() => ['search','waiting','applying'].includes(phase.value))
const groups = shallowRef<ReviewGroup[]>([])
const checked = ref<string[]>([])
const preview = shallowRef<ReturnType<typeof replay>>()
const external = computed(() => props.candidate && props.candidate.id !== base?.requestId)
const local = computed(() => !cloud.state.drawingId || store.isDirty.value)
const state = cloud.state
let controller: AbortController | undefined
let base: ReturnType<typeof snapshot> | undefined
let returnFocus: HTMLElement | null
function snapshot() {
  return {
    requestId: 'studio-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join(''),
    document: deepClone(store.doc.value), boardId: store.activeArtboard.value.id,
    selectedIds: [...store.ui.selectedIds], prompt: prompt.value.trim(),
    drawingId: state.drawingId, baseEtag: state.workingEtag,
    source: source.value && { id: source.value.id, version: source.value.version },
  }
}
function clear() {
  controller?.abort()
  controller = undefined
  if (base && props.candidate?.id === base.requestId) emit('loaded', null)
  base = undefined
  preview.value = undefined
  groups.value = []
  checked.value = []
  message.value = ''
  phase.value = 'idle'
}
function close() {
  clear()
  open.value = false
  nextTick(() => (returnFocus?.isConnected ? returnFocus : trigger.value)?.focus())
}
function launch() {
  returnFocus = document.activeElement as HTMLElement
  open.value = true
  nextTick(() => input.value?.focus())
}
defineExpose({launch})
onUnmounted(() => controller?.abort())
watch([() => store.doc.value, () => store.ui.selectedIds.join('\0'), () => state.drawingId,
  () => state.workingEtag, revision], () => {
  if (!base) return
  clear()
  phase.value = 'stale'
  message.value = '圖面、版本或選取已變更。請以目前範圍重新產生。'
}, {flush:'sync'})
watch(revision, () => {
  clear()
  open.value = false
  prompt.value = query.value = detail.value = ''
  cards.value = []
  source.value = undefined
})
watch(() => props.candidate, candidate => {
  if (candidate && base && candidate.id !== base.requestId) {
    clear()
    message.value = '請先處理外部候選'
  }
})
function fail(error: unknown) {
  phase.value = 'error'
  message.value = error instanceof Error ? error.message : '無法完成操作'
}
function sourceUrl(card: Card) {
  return '/api/profile/knowledge/source/' + card.kind + '/' + encodeURIComponent(card.id) + '/' + card.version +
    (card.etag ? '?etag=' + encodeURIComponent(card.etag) : '')
}
async function search(card?: Card) {
  if (busy.value) return
  const request = controller = new AbortController()
  phase.value = 'search'
  message.value = detail.value = ''
  try {
    if (card) {
      const data = await api.callJson<{card:Card;source:unknown}>(sourceUrl(card))
      if (request.signal.aborted) return
      if (card.kind === 'module') {
        source.value = data.card
        prompt.value = '使用模組'
      } else detail.value = JSON.stringify(data.source, null, 2)
    } else {
      source.value = undefined
      cards.value = []
      const data = await api.callJson<{cards:Card[]}>('/api/profile/knowledge/search?cardsOnly=true&q=' + encodeURIComponent(query.value))
      if (request.signal.aborted) return
      cards.value = data.cards
      if (!cards.value.length) message.value = '查無符合條件的資產'
    }
    phase.value = 'idle'
  } catch (e) { if (!request.signal.aborted) fail(e) }
}
function rebuild(ids: string[]) {
  if (!base || phase.value === 'applying') return
  preview.value = undefined
  checked.value = ids
  emit('loaded', null)
  message.value = ''
  phase.value = 'review'
  try {
    const next = replay(base.document, groups.value, ids, base.requestId)
    checked.value = next.enabled
    preview.value = next
    emit('loaded', {
      id: base.requestId, drawingId: base.drawingId ?? '', baseEtag: base.baseEtag ?? '',
      status: 'pending', createdAt: next.document.updatedAt, document: next.document,
      summary: {commandCount: next.commands.length, createdIds: next.result.createdIds ?? [], affectedIds: next.result.affectedIds ?? []},
    })
    emit('preview', true)
  } catch (e) { message.value = e instanceof Error ? e.message : '重算失敗' }
}
async function generate() {
  if (busy.value || external.value || !prompt.value.trim() || state.saveStatus === 'saving') return
  clear()
  const request = controller = new AbortController()
  const body = base = snapshot()
  phase.value = 'waiting'
  try {
    const data = await api.callJson<Answer>('/api/profile/ai-draft', {method:'POST', write:true, body, aiSignal:request.signal})
    if (base !== body) return
    if (data.requestId !== body.requestId) throw Error('回應識別不符')
    if (data.clarification) {
      message.value = data.clarification
      phase.value = 'clarify'
      return
    }
    const card = source.value
    const version = card && (await api.callJson<{source:api.ModuleVersionItem}>(sourceUrl(card))).source
    if (base !== body) return
    let blockedMsg = ''
    groups.value = compileAi(body.document, body.boardId, body.selectedIds, data.operations, card && version ? {
      type:'module.insert', moduleId:card.id, moduleName:card.name, versionNum:card.version, mode:'pinned',
      nodes:version.nodes, bindings:version.bindings, x:160, y:120,
    } : undefined, reason => { blockedMsg = reason })
    rebuild(groups.value.map(g => g.id))
    if (blockedMsg) message.value = '已略過受限項：' + blockedMsg
  } catch (e) { if (base === body) fail(e) }
}
async function apply() {
  const body = base
  const seen = preview.value
  if (!body || !seen || busy.value || external.value || state.saveStatus === 'saving' || state.candidateApplying) return
  phase.value = 'applying'
  const saved = !local.value
  try {
    const ack = await api.callJson<Answer>('/api/profile/ai-draft/check', {method:'POST', write:true, body})
    if (base !== body) return
    if (ack.requestId !== body.requestId || state.saveStatus as string === 'saving') throw Error('請重新確認基準')
    const next = replay(body.document, groups.value, checked.value, body.requestId)
    if (contentKey(next.document) !== contentKey(seen.document)) throw Error('結果與預覽不符')
    if (saved && body.drawingId && body.baseEtag) {
      const candidate = await api.submitCandidateCommands(body.drawingId, {
        requestId: body.requestId, baseEtag: body.baseEtag, commands: next.commands,
      })
      if (base !== body || contentKey(candidate.document) !== contentKey(seen.document)) {
        if (candidate.status === 'pending' && !candidate.id.startsWith('studio-')) await api.discardCandidateOnServer(candidate.drawingId,candidate.id)
        throw Error('伺服器結果或基準與預覽不符')
      }
      if (!await cloud.adoptCandidate(candidate)) throw Error('請核對伺服器候選狀態後再操作')
    } else {
      const result = store.dispatchBatch(next.commands, {provenance:'ai_candidate', seed:body.requestId})
      if (!result.ok) throw Error(result.reason)
      store.showToast('已套到畫布，尚未儲存。Ctrl+Z 復原，Ctrl+S 儲存')
    }
    close()
  } catch (e) {
    if (base === body) {
      clear()
      fail(e)
    }
  }
}
</script>
<template>
  <section v-if="!external" class="studio-ai" :data-phase="phase" @keydown.stop @keydown.esc.prevent="!busy ? close() : phase !== 'applying' && clear()">
    <button v-if="!open" ref="trigger" @click="launch">✦ Studio AI · {{ store.ui.selectedIds.length || '建單站初稿' }}</button>
    <template v-else>
      <div class="row">
        <strong>{{ store.activeArtboard.value.name }} · {{ store.ui.selectedIds.length }} 個選取</strong>
        <button :disabled="phase === 'applying'" @click="close">關閉</button>
      </div>
      <small>{{ local ? '使用本地工作稿 · 採用後請 Ctrl+S' : '已同步 · 採用時儲存' }}</small>
      <template v-if="!groups.length">
        <div class="row">
          <input ref="input" v-model="prompt" maxlength="2000" :disabled="busy" aria-label="AI 指令" placeholder="建立溝槽寬100px 深200px" @keydown.enter="!$event.isComposing && generate()">
          <button v-if="busy" @click="clear">取消</button>
          <button v-else :disabled="!prompt.trim() || state.saveStatus === 'saving'" @click="generate">{{ phase === 'error' ? '重試' : '產生預覽' }}</button>
        </div>
        <button v-if="source" :disabled="busy" @click="source = undefined">{{ source.name }} v{{ source.version }} ×</button>
        <details>
          <summary>找可用模組與工程圖</summary>
          <div class="row"><input v-model="query" aria-label="規格搜尋" placeholder="50 nm" @keydown.enter="!$event.isComposing && search()"><button :disabled="busy" @click="search()">搜尋</button></div>
          <article v-for="c in cards" :key="c.kind+c.id+c.version">
            <button :disabled="busy" @click="search(c)">{{ c.kind === 'module' ? '引用' : '檢視' }} {{ c.name }} v{{ c.version }}</button>
            <div>{{ c.reasons.join('、') }} · {{ c.locations.join('、') }}</div>
            <div>條件 {{ c.conditions.join('、') }} · 參數 {{ c.parameters.join('、') }}</div>
            <div>依賴 {{ c.dependencies.join('、') }} · 缺項 {{ c.missing.join('、') }}</div>
          </article>
          <pre v-if="detail">{{ detail }}</pre>
        </details>
      </template>
      <template v-else>
        <div>AI 建議 · {{ source?.name }} {{ source ? 'v'+source.version : '' }}</div>
        <label v-for="g in groups" :key="g.id">
          <input type="checkbox" :checked="checked.includes(g.id)" :disabled="busy || g.dependsOn.some(id => !checked.includes(id))"
            @change="rebuild(checked.includes(g.id) ? checked.filter(id => id !== g.id) : [...checked,g.id])">
          {{ g.id }} {{ g.label }} {{ g.dependsOn.length ? '依賴 '+g.dependsOn.join(',') : '' }}
        </label>
        <div class="row">
          <button :disabled="busy" @click="rebuild(groups.map(g => g.id))">全選</button>
          <button :disabled="busy" @click="emit('preview', false)" @dblclick="emit('preview', true)">原圖</button>
          <button @click="emit('preview', true)">預覽</button>
          <button :disabled="busy || !preview || state.saveStatus === 'saving'" @click="apply">採用所選 ({{ checked.length }})</button>
          <button :disabled="busy" @click="clear">捨棄</button>
        </div>
      </template>
      <div role="status">{{ busy ? (phase === 'applying' ? '採用中…' : '處理中…') : message }}</div>
    </template>
  </section>
</template>
<style scoped>
.studio-ai { position:absolute; top:12px; left:50%; transform:translateX(-50%); z-index:27; max-width:min(450px,49%); max-height:65%; overflow:auto; background:var(--panel,#fff); color:var(--text,#12263e); padding:6px; border-radius:9px; box-shadow:0 3px 14px #0003; font-size:13px; overflow-wrap:anywhere }
.row {display:flex; align-items:center; gap:5px; flex-wrap:wrap; justify-content:space-between; margin:5px 0}
input:not([type=checkbox]) {min-width:120px; width:260px; flex:1; padding:7px}
button,summary {cursor:pointer; padding:5px}
button:disabled {cursor:default; opacity:.55}
label,article {display:block; padding:6px 0}
pre {max-height:180px;overflow:auto}
</style>
