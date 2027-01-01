<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { revision } from '../../../shared/workspace'
import * as api from '../api'
import { compileAi } from '../commands/ai'
import { aiProjection } from '../state/aiProjection'
import { deepClone, getNodeBounds } from '../commands/bus'
import { contentKey, replay, resolveEnabled, type ReviewGroup } from '../state/aiReplay'
import type { StudioStore } from '../state/studioStore'
import type { CloudWorkspace } from '../state/useCloudWorkspace'
import StudioAiReview from './StudioAiReview.vue'
import StudioAiSearch, { type SemanticCardItem as Card } from './StudioAiSearch.vue'

interface Answer { requestId: string; operations: unknown; clarification?: string; images: unknown }

const props = defineProps<{
  store: StudioStore
  cloud: CloudWorkspace
  candidate: api.CandidateDetail | null
  showGhost?: boolean
}>()
const emit = defineEmits<{
  loaded: [api.CandidateDetail | null]
  preview: [boolean]
  focusNode: [string | null]
}>()

const { store, cloud } = props
const open = ref(false)
const searchOpen = ref(false)
const trigger = ref<HTMLButtonElement>()
const input = ref<HTMLInputElement>()
const prompt = ref('')
const query = ref('')
const cards = ref<Card[]>([])
const source = ref<Card>()
const detail = ref('')
const message = ref('')
const blockedNote = ref('')
const phase = ref<'idle' | 'search' | 'waiting' | 'review' | 'applying' | 'stale' | 'error' | 'clarify'>('idle')
const busy = computed(() => ['search', 'waiting', 'applying'].includes(phase.value))
const groups = shallowRef<ReviewGroup[]>([])
const checked = ref<string[]>([])
const preview = shallowRef<ReturnType<typeof replay>>()
const external = computed(() => Boolean(props.candidate && props.candidate.id !== base?.requestId))
const local = computed(() => !cloud.state.drawingId || store.isDirty.value)
const state = cloud.state

let controller: AbortController | undefined
let base: ReturnType<typeof snapshot> | undefined
let returnFocus: HTMLElement | null = null

const selectedNodes = computed(() => store.ui.selectedIds.map((id) => store.doc.value.nodes[id]).filter(Boolean))

const scopeSummary = computed(() => {
  const nodes = selectedNodes.value
  if (!nodes.length) return '空白／目前畫板'
  if (nodes.length === 1) {
    const n = nodes[0]
    return `${n.name}${n.moduleRef ? ` (v${n.moduleRef.versionNum})` : ''}`
  }
  return `${nodes[0].name} 等 ${nodes.length} 個物件`
})

const triggerLabel = computed(() => {
  const nodes = selectedNodes.value
  if (!nodes.length) return '建單站初稿'
  if (nodes.length === 1) return nodes[0].name.slice(0, 14) + (nodes[0].name.length > 14 ? '…' : '')
  return `${nodes.length} 個物件`
})

const quickPrompts = computed(() => {
  const nodes = selectedNodes.value
  if (!nodes.length) {
    return [
      { label: '建溝槽初稿', text: '建立溝槽寬100px 深200px' },
      { label: '字級 16', text: '字級設為16' },
      { label: '切換圖例', text: store.activeArtboard.value.styleOverrides?.showLegend === false ? '顯示圖例' : '隱藏圖例' },
    ]
  }
  if (nodes.length > 1 && nodes.every((n) => n.type === 'trench')) {
    return [
      { label: '各加深 20%', text: '加深20%' },
      { label: '圓角 5px', text: '圓角設為5px' },
      { label: '右移 10px', text: '右移10px' },
    ]
  }
  if (nodes.length === 1 && nodes[0].type === 'trench') {
    return [
      { label: '加深 20%', text: '加深20%' },
      { label: '圓角 5px', text: '圓角設為5px' },
      { label: '右移 + 圓角', text: '右移10px 圓角設為5px' },
      { label: '相依測試', text: '相依測試' },
    ]
  }
  return [{ label: '右移 10px', text: '右移10px' }, { label: '標註更新', text: '標註改為Gate' }]
})

const anchorStyle = computed(() => {
  const hud = store.ui.workspace === 'hud'
  const leftInset = hud ? (store.ui.leftCollapsed ? 16 : 258) : 44 + (store.ui.leftCollapsed ? 0 : 230)
  const rightInset = hud ? (store.ui.rightCollapsed ? 16 : 296) : (store.ui.rightCollapsed ? 0 : 272)
  const centerX = `calc(${leftInset}px + (100% - ${leftInset + rightInset}px) / 2)`
  if (open.value) {
    let placeTop = false
    if (phase.value !== 'review' && selectedNodes.value.length) {
      const b = getNodeBounds(selectedNodes.value[0])
      if (b) placeTop = 36 + store.ui.view.y + (b.y + b.h / 2) * store.ui.view.scale > 420
    }
    return {
      left: centerX,
      ...(placeTop ? { top: '76px' } : { bottom: hud ? '74px' : '54px' }),
      maxWidth: `min(460px, calc(100% - ${leftInset + rightInset + 24}px))`,
      transform: 'translateX(-50%)',
    }
  }
  if (selectedNodes.value.length) {
    const boxes = selectedNodes.value.map(getNodeBounds).filter((b): b is NonNullable<typeof b> => Boolean(b))
    if (boxes.length) {
      const minX = Math.min(...boxes.map((b) => b.x))
      const maxX = Math.max(...boxes.map((b) => b.x + b.w))
      const minY = Math.min(...boxes.map((b) => b.y))
      const maxY = Math.max(...boxes.map((b) => b.y + b.h))
      const { x, y, scale } = store.ui.view
      const cx = (hud ? 0 : leftInset) + x + ((minX + maxX) / 2) * scale
      const belowY = 36 + y + maxY * scale + 18
      const aboveY = 36 + y + minY * scale - 44
      const topPx = belowY > 540 && aboveY > 78 ? aboveY : Math.max(78, Math.min(belowY, 560))
      return {
        left: `clamp(${leftInset + 96}px, ${Math.round(cx)}px, calc(100% - ${rightInset + 96}px))`,
        top: `min(${Math.round(topPx)}px, calc(100% - ${hud ? 110 : 56}px))`,
        transform: 'translateX(-50%)',
      }
    }
  }
  return { left: centerX, bottom: hud ? '74px' : '16px', transform: 'translateX(-50%)' }
})

function snapshot() {
  return {
    requestId: 'studio-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join(''),
    original: deepClone(store.doc.value),
    saved: !local.value,
    boardId: store.activeArtboard.value.id,
    selectedIds: [...store.ui.selectedIds],
    prompt: prompt.value.trim(),
    drawingId: state.drawingId,
    baseEtag: state.workingEtag,
    source: source.value && { id: source.value.id, version: source.value.version },
  }
}

function clear() {
  controller?.abort()
  controller = undefined
  if (base && props.candidate?.id === base.requestId) emit('loaded', null)
  emit('focusNode', null)
  base = undefined
  preview.value = undefined
  groups.value = []
  checked.value = []
  message.value = ''
  blockedNote.value = ''
  phase.value = 'idle'
}

function close() {
  clear()
  searchOpen.value = false
  open.value = false
  nextTick(() => (returnFocus?.isConnected ? returnFocus : trigger.value)?.focus())
}

function onEscape() {
  if (phase.value === 'applying') return
  if (searchOpen.value) { searchOpen.value = false; nextTick(() => input.value?.focus()); return }
  if (busy.value || groups.value.length) { clear(); nextTick(() => input.value?.focus()); return }
  close()
}

function focusSelection() {
  const boxes = selectedNodes.value.map(getNodeBounds).filter((b): b is NonNullable<typeof b> => Boolean(b))
  if (!boxes.length) return
  const cx = (Math.min(...boxes.map((b) => b.x)) + Math.max(...boxes.map((b) => b.x + b.w))) / 2
  const cy = (Math.min(...boxes.map((b) => b.y)) + Math.max(...boxes.map((b) => b.y + b.h))) / 2
  const stage = document.querySelector('.stage-svg') as SVGSVGElement | null
  if (stage) {
    const rect = stage.getBoundingClientRect()
    store.ui.view.x = rect.width / 2 - cx * store.ui.view.scale
    store.ui.view.y = rect.height / 2 - cy * store.ui.view.scale
  }
  emit('focusNode', selectedNodes.value[0].id)
}

function launch() {
  returnFocus = document.activeElement as HTMLElement
  open.value = true
  nextTick(() => input.value?.focus())
}
defineExpose({ launch })
onUnmounted(() => { controller?.abort(); emit('focusNode', null) })

watch([() => store.doc.value, () => store.ui.selectedIds.join('\0'), () => state.drawingId, () => state.workingEtag, revision], () => {
  if (!base) return
  clear()
  phase.value = 'stale'
  message.value = '圖面、版本或選取已變更。請以目前範圍重新產生。'
}, { flush: 'sync' })

watch(revision, () => {
  clear()
  open.value = searchOpen.value = false
  prompt.value = query.value = detail.value = ''
  cards.value = []
  source.value = undefined
})

watch(() => props.candidate, (candidate) => {
  if (candidate && base && candidate.id !== base.requestId) { clear(); message.value = '請先處理外部候選' }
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
      const data = await api.callJson<{ card: Card; source: unknown }>(sourceUrl(card))
      if (request.signal.aborted) return
      if (card.kind === 'module') {
        store.ui.selectedIds = []
        source.value = data.card
        prompt.value = '使用模組'
        searchOpen.value = false
        nextTick(() => input.value?.focus())
      }
      else detail.value = JSON.stringify(data.source, null, 2)
    } else {
      source.value = undefined
      cards.value = []
      const data = await api.callJson<{ cards: Card[] }>('/api/profile/knowledge/search?cardsOnly=true&q=' + encodeURIComponent(query.value))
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
  const enabled = resolveEnabled(groups.value, ids)
  checked.value = enabled
  emit('loaded', null)
  message.value = ''
  phase.value = 'review'
  if (!enabled.length) { message.value = '請選擇可採用的項目'; return }
  try {
    const next = replay(base.original, groups.value, enabled, base.requestId)
    checked.value = next.enabled
    preview.value = next
    emit('loaded', {
      id: base.requestId, drawingId: base.drawingId ?? '', baseEtag: base.baseEtag ?? '',
      status: 'pending', createdAt: next.document.updatedAt, document: next.document,
      summary: { commandCount: next.commands.length, createdIds: next.result.createdIds ?? [], affectedIds: next.result.affectedIds ?? [] },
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
    const { original, ...scope } = body
    const wire = { ...scope, ...await aiProjection(original) }
    if (base !== body) return
    const data = await api.callJson<Answer>('/api/profile/ai-draft', { method: 'POST', write: true, body: wire, aiSignal: request.signal })
    if (base !== body) return
    if (data.requestId !== body.requestId || contentKey(data.images) !== contentKey(wire.images)) throw Error('回應識別或底圖來源不符')
    if (data.clarification) { message.value = data.clarification; phase.value = 'clarify'; nextTick(() => input.value?.focus()); return }
    const card = source.value
    const version = card && (await api.callJson<{ source: api.ModuleVersionItem }>(sourceUrl(card))).source
    if (base !== body) return
    let blockedMsg = ''
    groups.value = compileAi(
      body.original, body.boardId, body.selectedIds, data.operations,
      card && version ? { type: 'module.insert', moduleId: card.id, moduleName: card.name, versionNum: card.version, mode: 'pinned', nodes: version.nodes, bindings: version.bindings, x: 160, y: 120 } : undefined,
      (reason) => { blockedMsg = reason },
    )
    blockedNote.value = blockedMsg
    rebuild(groups.value.map((g) => g.id))
  } catch (e) { if (base === body) fail(e) }
}

async function apply() {
  const body = base
  const seen = preview.value
  if (!body || !seen || busy.value || external.value || state.saveStatus === 'saving' || state.candidateApplying) return
  phase.value = 'applying'
  try {
    const { original, ...scope } = body
    const wire = { ...scope, ...await aiProjection(original) }
    if (base !== body) return
    const ack = await api.callJson<Answer>('/api/profile/ai-draft/check', { method: 'POST', write: true, body: wire })
    if (base !== body) return
    if (ack.requestId !== body.requestId || (state.saveStatus as string) === 'saving') throw Error('請重新確認基準')
    if (contentKey(ack.images) !== contentKey(wire.images) || body.saved !== !local.value ||
      contentKey(original) !== contentKey(store.doc.value)) throw Error('底圖或圖稿已更新，請重新產生')
    const next = replay(original, groups.value, checked.value, body.requestId)
    if (contentKey(next.document) !== contentKey(seen.document)) throw Error('結果與預覽不符')
    if (body.saved && body.drawingId && body.baseEtag) {
      const candidate = await api.submitCandidateCommands(body.drawingId, { requestId: body.requestId, baseEtag: body.baseEtag, commands: next.commands })
      if (base !== body || contentKey(candidate.document) !== contentKey(seen.document)) {
        if (candidate.status === 'pending' && !candidate.id.startsWith('studio-')) await api.discardCandidateOnServer(candidate.drawingId, candidate.id)
        throw Error('伺服器結果或基準與預覽不符')
      }
      if (!await cloud.adoptCandidate(candidate)) throw Error('請核對伺服器候選狀態後再操作')
    } else {
      const result = store.dispatchBatch(next.commands, { provenance: 'ai_candidate', seed: body.requestId })
      if (!result.ok) throw Error(result.reason)
      store.showToast('已套到畫布，尚未儲存。Ctrl+Z 復原，Ctrl+S 儲存')
    }
    if (!state.conflict.open) {
      const kept = body.selectedIds.filter((id) => Boolean(store.doc.value.nodes[id]))
      const created = (next.result.createdIds ?? []).filter((id) => Boolean(store.doc.value.nodes[id]))
      store.ui.selectedIds = kept.length ? kept : created
    }
    close()
  } catch (e) { if (base === body) { clear(); fail(e) } }
}
</script>

<template>
  <section
    v-if="!external"
    class="studio-ai"
    :class="{ expanded: open }"
    :style="anchorStyle"
    :data-phase="phase"
    role="region"
    aria-label="Studio AI 情境列"
  >
    <button v-if="!open" ref="trigger" type="button" class="ai-pill" @click="launch">
      <span class="ai-spark">✦</span>
      <span>Studio AI</span>
      <span class="ai-pill-sep">·</span>
      <span class="ai-pill-scope">{{ triggerLabel }}</span>
    </button>

    <div
      v-else
      class="ai-card"
      @keydown.stop
      @keydown.esc="!$event.isComposing && ($event.preventDefault(), onEscape())"
    >
      <header class="ai-head">
        <button
          type="button"
          class="ai-scope"
          :title="`${store.activeArtboard.value.name} · ${scopeSummary}（點擊定位）`"
          @click="focusSelection"
          @mouseenter="emit('focusNode', store.ui.selectedIds[0] ?? null)"
          @mouseleave="emit('focusNode', null)"
        >
          <span class="ai-spark">✦</span>
          <strong>{{ store.activeArtboard.value.name }}</strong>
          <span class="ai-dot">·</span>
          <span class="ai-target-name">{{ scopeSummary }}</span>
          <span v-if="store.ui.selectedIds.length" class="ai-count">×{{ store.ui.selectedIds.length }}</span>
        </button>

        <div class="ai-head-right">
          <span class="ai-storage" :class="local ? 'is-local' : 'is-cloud'">
            {{ local ? '本地工作稿 · 需 Ctrl+S' : '已同步 · 採用並儲存' }}
          </span>
          <button type="button" class="ai-icon-btn" :disabled="phase === 'applying'" title="關閉 (Esc)" aria-label="關閉" @click="close">✕</button>
        </div>
      </header>

      <template v-if="!groups.length">
        <div class="ai-input-row">
          <input
            ref="input"
            v-model="prompt"
            class="ai-input"
            maxlength="2000"
            :disabled="busy"
            aria-label="AI 指令"
            :placeholder="store.ui.selectedIds.length ? '輸入局部修改，例如：加深20%、圓角設為5px…' : '輸入單站初稿需求，例如：建立溝槽寬100px 深200px'"
            @keydown.enter="!$event.isComposing && generate()"
          />
          <button v-if="busy" type="button" class="ai-btn danger" @click="clear">取消</button>
          <button v-else type="button" class="ai-btn primary" :disabled="!prompt.trim() || state.saveStatus === 'saving'" @click="generate">
            {{ phase === 'error' ? '重試' : phase === 'stale' ? '以目前範圍重算' : '產生預覽' }}
          </button>
        </div>

        <div class="ai-chips">
          <span v-if="source" class="ai-source-chip">
            📦 {{ source.name }} v{{ source.version }}
            <button type="button" class="ai-chip-x" :disabled="busy" aria-label="移除來源模組" @click="source = undefined">×</button>
          </span>
          <button v-for="q in quickPrompts" :key="q.label" type="button" class="ai-chip" :disabled="busy" @click="prompt = q.text; input?.focus()">{{ q.label }}</button>
          <button type="button" class="ai-chip ghost" :class="{ active: searchOpen }" :disabled="busy" @click="searchOpen = !searchOpen">🔍 找可用模組</button>
        </div>

        <StudioAiSearch v-if="searchOpen" v-model:query="query" :cards="cards" :detail="detail" :busy="busy" @search="search" />
      </template>

      <StudioAiReview
        v-else
        :groups="groups"
        :checked="checked"
        :blocked-note="blockedNote"
        :source-label="source ? `${source.name} v${source.version}` : ''"
        :show-ghost="showGhost"
        :busy="busy"
        :can-apply="Boolean(preview) && state.saveStatus !== 'saving'"
        :created-ids="preview?.result.createdIds"
        @toggle="rebuild(checked.includes($event) ? checked.filter((id) => id !== $event) : [...checked, $event])"
        @select-all="rebuild(groups.map((g) => g.id))"
        @preview="emit('preview', $event)"
        @focus-node="emit('focusNode', $event)"
        @apply="apply"
        @discard="clear"
      />

      <div v-if="busy || message" role="status" class="ai-status" :class="{ 'is-error': phase === 'error', 'is-warn': phase === 'clarify' || phase === 'stale' }">
        <span v-if="busy" class="ai-spinner" aria-hidden="true" />
        <span>{{ busy ? (phase === 'applying' ? '正在驗證並套用至畫布…' : phase === 'search' ? '正在搜尋授權工程知識…' : '正在產生候選預覽（畫布仍可操作）…') : message }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.studio-ai { position: absolute; z-index: 28; pointer-events: auto; font-family: var(--font-sans); color: var(--ink); transition: top var(--duration-fast) var(--ease), left var(--duration-fast) var(--ease); }
.ai-pill { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px; border-radius: var(--radius-pill); border: 1px solid color-mix(in srgb, var(--accent) 42%, var(--line-strong)); background: var(--topbar-bg, var(--surface)); backdrop-filter: blur(10px); color: var(--ink); font-size: 12px; font-weight: 600; cursor: pointer; box-shadow: var(--shadow-md); white-space: nowrap; }
.ai-pill:hover { transform: translateY(-1px); border-color: var(--accent); box-shadow: var(--shadow-lg); }
.ai-spark { color: var(--accent); font-size: 13px; }
.ai-pill-sep, .ai-dot { color: var(--muted); }
.ai-pill-scope, .ai-target-name { color: var(--ink-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ai-pill-scope { font-weight: 500; max-width: 140px; }
.ai-card { width: 440px; max-width: 100%; max-height: min(64vh, 480px); display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: var(--radius-lg); border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--line-strong)); background: var(--surface); color: var(--ink); box-shadow: var(--shadow-lg); overflow-y: auto; }
.ai-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.ai-scope { display: inline-flex; align-items: center; gap: 5px; min-width: 0; padding: 3px 8px; border: 1px solid var(--line); border-radius: var(--radius-pill); background: var(--surface-subtle); color: var(--ink); font-size: 12px; cursor: pointer; max-width: 240px; }
.ai-scope strong { white-space: nowrap; font-weight: 600; }
.ai-count { padding: 0 5px; border-radius: var(--radius-pill); background: var(--accent-soft); color: var(--accent); font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; }
.ai-head-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.ai-storage { font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: var(--radius-pill); white-space: nowrap; }
.ai-storage.is-local { background: var(--warning-soft); color: var(--warning); border: 1px solid var(--warning-border); }
.ai-storage.is-cloud { background: var(--success-soft); color: var(--success); border: 1px solid var(--success-border); }
.ai-icon-btn { width: 24px; height: 24px; border: 1px solid transparent; border-radius: var(--radius-sm); background: transparent; color: var(--muted); font-size: 12px; cursor: pointer; display: grid; place-items: center; }
.ai-icon-btn:hover:not(:disabled) { background: var(--surface-hover); color: var(--ink); }
.ai-input-row { display: flex; align-items: center; gap: 6px; }
.ai-input { flex: 1; min-width: 0; height: 34px; padding: 0 10px; border: 1px solid var(--line-strong); border-radius: var(--radius); background: var(--surface-subtle); color: var(--ink); font-size: 12.5px; outline: none; }
.ai-input:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--focus-ring); background: var(--surface); }
.ai-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.ai-chip { height: 24px; padding: 0 8px; border-radius: var(--radius-pill); border: 1px solid var(--line); background: var(--surface-subtle); color: var(--ink-secondary); font-size: 11px; cursor: pointer; white-space: nowrap; }
.ai-chip:hover:not(:disabled), .ai-chip.ghost.active { border-color: var(--accent-border); background: var(--accent-soft); color: var(--accent); }
.ai-source-chip { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 8px; border-radius: var(--radius-pill); background: var(--accent-soft); border: 1px solid var(--accent-border); color: var(--accent); font-size: 11px; font-weight: 600; }
.ai-chip-x { border: none; background: transparent; color: inherit; cursor: pointer; font-size: 13px; padding: 0 2px; line-height: 1; }
.ai-btn { height: 32px; padding: 0 11px; border-radius: var(--radius); border: 1px solid var(--line-strong); background: var(--surface-subtle); color: var(--ink); font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.ai-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.ai-btn.primary:hover:not(:disabled) { background: var(--accent-hover); }
.ai-btn.danger { background: var(--danger-soft); border-color: var(--danger-border); color: var(--danger); font-weight: 600; }
.ai-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ai-status { display: flex; align-items: center; gap: 7px; padding: 6px 9px; border-radius: var(--radius-sm); font-size: 11.5px; background: var(--surface-subtle); color: var(--ink-secondary); border: 1px solid var(--line); }
.ai-status.is-error { background: var(--danger-soft); color: var(--danger); border-color: var(--danger-border); }
.ai-status.is-warn { background: var(--warning-soft); color: var(--warning); border-color: var(--warning-border); }
.ai-spinner { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--accent-border); border-top-color: var(--accent); animation: ai-spin 0.7s linear infinite; flex-shrink: 0; }
@keyframes ai-spin { to { transform: rotate(360deg); } }
</style>
