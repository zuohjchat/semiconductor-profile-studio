<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as apiW2 from '../apiWave2'
import { previewReimportSteps, type ReimportDiffPreview } from '../process/engine'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

type FlowTableParseResult = Awaited<ReturnType<typeof apiW2.parseFlowTable>>

const props = defineProps<{
  open: boolean
  store: StudioStore
  timeline: ProcessTimelineState
  filename: string
  contentBase64: string
  parsed: FlowTableParseResult | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'update:parsed', val: FlowTableParseResult): void
}>()

const busySheet = ref(false)
const sheetError = ref('')
const unmatchedPolicy = ref<'keep' | 'remove'>('keep')

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      unmatchedPolicy.value = 'keep'
      sheetError.value = ''
    }
  },
)

const existingSteps = computed(() => props.timeline.flow.value?.steps ?? [])

const diff = computed<ReimportDiffPreview | null>(() => {
  if (!props.parsed) return null
  return previewReimportSteps(existingSteps.value, props.parsed.rows, props.store.doc.value)
})

const isFreshImport = computed(() => existingSteps.value.length === 0)

async function onChangeSheet(e: Event) {
  const sheet = (e.target as HTMLSelectElement).value
  if (!sheet || !props.contentBase64) return
  busySheet.value = true
  sheetError.value = ''
  try {
    const next = await apiW2.parseFlowTable({
      filename: props.filename,
      contentBase64: props.contentBase64,
      sheet,
    })
    emit('update:parsed', next)
  } catch (err) {
    sheetError.value = err instanceof Error ? err.message : '切換工作表解析失敗'
  } finally {
    busySheet.value = false
  }
}

function confirmImport() {
  if (!props.parsed) return
  const res = props.store.dispatch({
    type: 'flow.import_steps',
    flowName: props.filename.replace(/\.(csv|xlsx)$/i, ''),
    rows: props.parsed.rows,
    defaultMode: 'pending',
    unmatchedPolicy: diff.value && diff.value.removed.length > 0 ? unmatchedPolicy.value : 'keep',
    sourceFile: { name: props.filename, sheet: props.parsed.sheet },
  })
  if (res.ok) {
    props.timeline.dockExpanded.value = true
    const warnCount = props.parsed.issues?.length ?? 0
    const warnTxt = warnCount > 0 ? `（含 ${warnCount} 列異常已列於檢查清單）` : ''
    props.store.showToast(`已完成站表套用：${props.parsed.rows.length} 站「${props.filename}」${warnTxt}（Ctrl+Z 可一次復原）`)
    emit('close')
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open && parsed && diff" class="rim-backdrop" @click.self="emit('close')">
    <div class="rim-modal" role="dialog" aria-modal="true" aria-label="站表匯入差異預覽">
      <div class="rim-hdr">
        <div>
          <h3>{{ isFreshImport ? '站表匯入預覽' : '重新匯入站表 · 差異預覽與資料保護' }}</h3>
          <p class="rim-sub">
            檔案：<strong>{{ filename }}</strong> · 解析 {{ parsed.rows.length }} 站
            <template v-if="parsed.summary.duplicateNameCount"> · 同名站 {{ parsed.summary.duplicateNameCount }} 組</template>
          </p>
        </div>
        <button type="button" class="rim-close" @click="emit('close')">✕</button>
      </div>

      <div v-if="parsed.availableSheets.length > 1" class="rim-sheet-row">
        <label>工作表：</label>
        <select :value="parsed.sheet" :disabled="busySheet" @change="onChangeSheet">
          <option v-for="sh in parsed.availableSheets" :key="sh" :value="sh">{{ sh }}</option>
        </select>
        <span v-if="busySheet" class="rim-muted">解析中…</span>
        <span v-if="sheetError" class="rim-err">{{ sheetError }}</span>
      </div>

      <!-- Diff summary tiles -->
      <div class="rim-tiles">
        <div class="rim-tile add"><span>新增</span><strong>{{ diff.added.length }}</strong></div>
        <div class="rim-tile mod"><span>修改</span><strong>{{ diff.modifiedCount }}</strong></div>
        <div class="rim-tile mov"><span>順序異動</span><strong>{{ diff.movedCount }}</strong></div>
        <div class="rim-tile same"><span>未變動</span><strong>{{ diff.unchangedCount }}</strong></div>
        <div class="rim-tile rem" :class="{ danger: diff.removedWithWorkCount > 0 }">
          <span>未匹配 / 可能移除</span>
          <strong>{{ diff.removed.length }}</strong>
        </div>
      </div>

      <div class="rim-body">
        <!-- Row parse issues (formula rejection, missing columns, etc.) -->
        <div v-if="parsed.issues.length" class="rim-box warn">
          <div class="rim-box-title">⚠ 站表異常列（共 {{ parsed.issues.length }} 筆，未靜默略過）</div>
          <ul>
            <li v-for="(iss, idx) in parsed.issues.slice(0, 8)" :key="idx">
              [第 {{ iss.row }} 列 · {{ iss.sheet }}] {{ iss.reason }}
            </li>
            <li v-if="parsed.issues.length > 8" class="rim-muted">…尚有 {{ parsed.issues.length - 8 }} 筆異常列</li>
          </ul>
        </div>

        <!-- Warnings from diff matcher -->
        <div v-if="diff.warnings.length" class="rim-box warn">
          <div class="rim-box-title">⚠ 配對與資料保護提示</div>
          <ul>
            <li v-for="(w, idx) in diff.warnings.slice(0, 8)" :key="idx">{{ w }}</li>
          </ul>
        </div>

        <!-- Unmatched / potentially removed steps with protection choice -->
        <div v-if="diff.removed.length" class="rim-box" :class="diff.removedWithWorkCount > 0 ? 'danger' : 'neutral'">
          <div class="rim-box-title">
            未匹配既有站點（{{ diff.removed.length }} 站{{ diff.removedWithWorkCount > 0 ? `，其中 ${diff.removedWithWorkCount} 站含既有工程成果` : '' }}）
          </div>
          <div class="rim-list">
            <div v-for="r in diff.removed.slice(0, 12)" :key="r.existing.id" class="rim-item">
              <span class="rim-code">{{ r.existing.stepCode }}</span>
              <span class="rim-name">{{ r.existing.name }}</span>
              <span v-if="r.workSummary.length" class="rim-work-tag">{{ r.workSummary.join(' · ') }}</span>
              <span v-else class="rim-muted">尚無圖面</span>
            </div>
            <div v-if="diff.removed.length > 12" class="rim-muted">…尚有 {{ diff.removed.length - 12 }} 個未匹配站點</div>
          </div>

          <div class="rim-policy">
            <label>
              <input v-model="unmatchedPolicy" type="radio" value="keep" />
              <span><strong>保留未匹配站點（建議）</strong>：保留既有圖面、規格、量測與變體成果，移至流程尾端</span>
            </label>
            <label>
              <input v-model="unmatchedPolicy" type="radio" value="remove" />
              <span><strong>移除未匹配站點</strong>：從流程與實驗變體移除上述站點（確認後仍可一次 Ctrl+Z 復原）</span>
            </label>
          </div>
        </div>

        <!-- Ambiguous / Pending Pairing items -->
        <div v-if="diff.pendingPairing.length" class="rim-box warn">
          <div class="rim-box-title">⚠ 待配對站點（{{ diff.pendingPairing.length }} 筆，不可按順序猜配，已保護既有站點）</div>
          <div class="rim-list">
            <div v-for="p in diff.pendingPairing.slice(0, 10)" :key="p.incomingIndex" class="rim-item">
              <span class="rim-code">{{ p.incoming.stepCode }}</span>
              <span class="rim-name">{{ p.incoming.name }}</span>
              <span class="rim-muted">{{ p.reason }}</span>
            </div>
          </div>
        </div>

        <!-- Added & Modified preview -->
        <div v-if="diff.added.length" class="rim-box neutral">
          <div class="rim-box-title">＋ 新增站點（{{ diff.added.length }} 站，預設標為「待補」）</div>
          <div class="rim-list">
            <div v-for="(a, idx) in diff.added.slice(0, 10)" :key="idx" class="rim-item">
              <span class="rim-code">{{ a.incoming.stepCode }}</span>
              <span class="rim-name">{{ a.incoming.name }}</span>
              <span v-if="a.incoming.sourceRow" class="rim-muted">第 {{ a.incoming.sourceRow }} 列</span>
            </div>
            <div v-if="diff.added.length > 10" class="rim-muted">…尚有 {{ diff.added.length - 10 }} 站</div>
          </div>
        </div>

        <div v-if="diff.modifiedCount > 0 || diff.movedCount > 0" class="rim-box neutral">
          <div class="rim-box-title">~ 屬性修改 / 順序異動（保留既有穩定站點 ID 與圖面）</div>
          <div class="rim-list">
            <div
              v-for="m in diff.matched.filter((x) => x.modified || x.moved).slice(0, 10)"
              :key="m.existingId"
              class="rim-item"
            >
              <span class="rim-code">{{ m.incoming.stepCode }}</span>
              <span class="rim-name">{{ m.incoming.name }}</span>
              <span class="rim-muted">
                {{ [m.moved ? `順序 #${m.oldOrder}→#${m.newOrder}` : '', ...m.changes].filter(Boolean).join(' · ') }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="rim-foot">
        <span class="rim-muted">取消不會異動原文件；套用為單一交易，支援一次 Undo / Redo。</span>
        <div class="rim-foot-btns">
          <button type="button" class="rim-btn" @click="emit('close')">取消</button>
          <button type="button" class="rim-btn primary" @click="confirmImport">
            確認套用（{{ parsed.rows.length }} 站）
          </button>
        </div>
      </div>
    </div>
    </div>
  </Teleport>
</template>

<style scoped>
.rim-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); display: flex; align-items: center; justify-content: center; z-index: 1200; padding: 16px; }
.rim-modal { width: min(680px, 100%); max-height: 86vh; display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--line-strong); border-radius: 10px; box-shadow: var(--shadow-lg); overflow: hidden; font-size: 12px; color: var(--ink); }
.rim-hdr { display: flex; align-items: flex-start; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--line); }
.rim-hdr h3 { margin: 0; font-size: 14px; font-weight: 700; }
.rim-sub { margin: 3px 0 0; font-size: 11.5px; color: var(--muted); }
.rim-close { border: none; background: transparent; color: var(--muted); font-size: 15px; cursor: pointer; padding: 2px 6px; }
.rim-sheet-row { display: flex; align-items: center; gap: 8px; padding: 8px 16px; background: var(--surface-subtle); border-bottom: 1px solid var(--line); font-size: 11.5px; }
.rim-sheet-row select { height: 26px; padding: 0 8px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface); color: var(--ink); }
.rim-tiles { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; padding: 10px 16px; border-bottom: 1px solid var(--line); }
.rim-tile { display: flex; flex-direction: column; gap: 2px; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--surface-subtle); }
.rim-tile span { font-size: 10px; color: var(--muted); }
.rim-tile strong { font-size: 15px; font-family: var(--font-mono); }
.rim-tile.add strong { color: #059669; }
.rim-tile.mod strong, .rim-tile.mov strong { color: #d97706; }
.rim-tile.rem.danger { border-color: rgba(220, 38, 38, 0.55); background: rgba(220, 38, 38, 0.06); }
.rim-tile.rem.danger strong { color: #dc2626; }
.rim-body { flex: 1; overflow-y: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
.rim-box { border: 1px solid var(--line); border-radius: 7px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
.rim-box.warn { border-color: rgba(217, 119, 6, 0.45); background: rgba(217, 119, 6, 0.06); }
.rim-box.danger { border-color: rgba(220, 38, 38, 0.5); background: rgba(220, 38, 38, 0.05); }
.rim-box.neutral { background: var(--surface-subtle); }
.rim-box-title { font-size: 11.5px; font-weight: 700; }
.rim-box ul { margin: 0; padding-left: 16px; font-size: 11px; color: var(--ink-secondary); display: flex; flex-direction: column; gap: 2px; }
.rim-list { display: flex; flex-direction: column; gap: 4px; max-height: 150px; overflow-y: auto; }
.rim-item { display: flex; align-items: center; gap: 8px; font-size: 11px; }
.rim-code { font-family: var(--font-mono); font-weight: 700; color: var(--accent); min-width: 48px; }
.rim-name { font-weight: 600; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rim-work-tag { font-size: 10px; padding: 1px 6px; border-radius: 4px; background: rgba(220, 38, 38, 0.14); color: #dc2626; font-weight: 600; }
.rim-policy { display: flex; flex-direction: column; gap: 5px; margin-top: 4px; padding-top: 6px; border-top: 1px dashed var(--line); }
.rim-policy label { display: flex; align-items: flex-start; gap: 6px; font-size: 11px; cursor: pointer; }
.rim-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 16px; border-top: 1px solid var(--line); background: var(--surface-subtle); }
.rim-foot-btns { display: flex; gap: 8px; }
.rim-btn { height: 30px; padding: 0 12px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); color: var(--ink); font-size: 12px; font-weight: 600; cursor: pointer; }
.rim-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.rim-muted { font-size: 11px; color: var(--muted); }
.rim-err { color: #dc2626; font-size: 11px; }
</style>
