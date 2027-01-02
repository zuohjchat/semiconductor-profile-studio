<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { buildAutoDimensionCommands, type AutoDimensionCandidate } from '../annotations/autoDimension'
import type { EngineeringSpec, SpecUnit } from '../document/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const preview = computed(() => props.store.ui.autoDimPreview)
const quickSpecs = reactive<Record<string, { nominal: string; unit: SpecUnit }>>({})

watch(preview, (p) => {
  for (const k of Object.keys(quickSpecs)) delete quickSpecs[k]
  if (!p) return
  for (const c of p.candidates) {
    if (c.status === 'missing_spec' || c.state === 'ambiguous') {
      const defUnit: SpecUnit = c.featureKind.includes('oxide') ? 'nm' : c.featureKind.includes('angle') ? 'deg' : 'um'
      quickSpecs[c.autoKey] = { nominal: '', unit: defUnit }
    }
  }
})

const groupedCandidates = computed(() => {
  if (!preview.value) return []
  const map = new Map<string, { groupName: string; items: AutoDimensionCandidate[] }>()
  for (const c of preview.value.candidates) {
    const entry = map.get(c.groupId) ?? { groupName: c.groupName, items: [] }
    entry.items.push(c)
    map.set(c.groupId, entry)
  }
  return Array.from(map.entries()).map(([groupId, v]) => ({ groupId, ...v }))
})

const selectableCandidates = computed(() =>
  (preview.value?.candidates ?? []).filter((c) => c.state !== 'existing'),
)

const selectedCount = computed(() => props.store.ui.autoDimSelectedKeys.length)

function isChecked(key: string): boolean {
  return props.store.ui.autoDimSelectedKeys.includes(key)
}

function toggleKey(key: string) {
  const idx = props.store.ui.autoDimSelectedKeys.indexOf(key)
  if (idx >= 0) props.store.ui.autoDimSelectedKeys.splice(idx, 1)
  else props.store.ui.autoDimSelectedKeys.push(key)
}

function collectOverrides(): Record<string, EngineeringSpec> {
  const out: Record<string, EngineeringSpec> = {}
  for (const [key, draft] of Object.entries(quickSpecs)) {
    const val = Number(draft.nominal.trim())
    if (draft.nominal.trim() && Number.isFinite(val) && (draft.unit === 'deg' || val > 0)) {
      out[key] = { nominal: val, unit: draft.unit }
    }
  }
  return out
}

function applyCandidates(items: AutoDimensionCandidate[]) {
  if (!preview.value || !items.length) return
  const cmds = buildAutoDimensionCommands(props.store.doc.value, items, {
    artboardId: preview.value.artboardId,
    overrideSpecs: collectOverrides(),
  })
  if (!cmds.length) {
    props.store.showToast('沒有需要新增的標線（既有標線已自動去重保留）', 'warn')
    props.store.closeAutoDimPreview()
    return
  }
  const res = props.store.dispatchBatch(cmds)
  if (res.ok) {
    const dimCount = cmds.filter((c) => c.type === 'node.add').length
    props.store.showToast(`已建立 ${dimCount} 條工程規格標線（按 Ctrl+Z 可一次復原）`)
    props.store.closeAutoDimPreview()
  }
}

function applyAll() {
  applyCandidates(selectableCandidates.value)
}

function applySelected() {
  const set = new Set(props.store.ui.autoDimSelectedKeys)
  applyCandidates(selectableCandidates.value.filter((c) => set.has(c.autoKey)))
}
</script>

<template>
  <section v-if="store.ui.autoDimOpen && preview" class="ad-panel" role="dialog" aria-label="自動標線預覽">
    <header class="ad-hdr">
      <div class="ad-title-wrap">
        <strong>📐 自動標線預覽</strong>
        <span class="ad-scope">{{ preview.scopeLabel }}</span>
      </div>
      <button type="button" class="ad-close" title="關閉預覽" @click="store.closeAutoDimPreview()">✕</button>
    </header>

    <div class="ad-summary">
      <span class="pill blue">可新增 {{ preview.newCount }}</span>
      <span class="pill green">已存在去重 {{ preview.existingCount }}</span>
      <span v-if="preview.ambiguousCount" class="pill amber">待人工指定 {{ preview.ambiguousCount }}</span>
      <span class="ad-tip">不以示意像素充數；重跑不重複、不覆蓋手動位置與編號</span>
    </div>

    <div v-if="!preview.candidates.length" class="ad-empty">
      此範圍內無可自動辨識之結構特徵，請選取溝槽、疊層、摻雜區或分支後再試。
    </div>

    <div v-else class="ad-list">
      <div v-for="grp in groupedCandidates" :key="grp.groupId" class="ad-grp">
        <div class="ad-grp-title">{{ grp.groupName }}</div>
        <div
          v-for="c in grp.items"
          :key="c.autoKey"
          class="ad-row"
          :class="[c.state, c.status]"
        >
          <label class="ad-chk">
            <input
              type="checkbox"
              :disabled="c.state === 'existing'"
              :checked="isChecked(c.autoKey)"
              @change="toggleKey(c.autoKey)"
            />
            <span class="ad-name">{{ c.displayName }}</span>
          </label>
          <div class="ad-meta">
            <span v-if="c.state === 'existing'" class="tag existing">已存在</span>
            <span v-else-if="c.state === 'ambiguous'" class="tag ambig">需手動端點</span>
            <span v-else-if="c.status === 'missing_spec'" class="tag miss">缺規格</span>
            <span v-else class="tag ok">{{ c.previewLabel }}</span>
          </div>
          <div v-if="c.reason" class="ad-reason">{{ c.reason }}</div>
          <div v-if="c.state !== 'existing' && quickSpecs[c.autoKey]" class="ad-fill">
            <input
              v-model="quickSpecs[c.autoKey].nominal"
              type="number"
              step="any"
              placeholder="選填補值（留空僅顯名稱）"
            />
            <select v-model="quickSpecs[c.autoKey].unit">
              <option value="nm">nm</option>
              <option value="um">μm</option>
              <option value="A">Å</option>
              <option value="deg">°</option>
            </select>
          </div>
        </div>
      </div>
    </div>

    <footer class="ad-foot">
      <button type="button" class="ad-btn primary" :disabled="!selectableCandidates.length" @click="applyAll">
        全部採用 ({{ selectableCandidates.length }})
      </button>
      <button type="button" class="ad-btn" :disabled="!selectedCount" @click="applySelected">
        採用所選 ({{ selectedCount }})
      </button>
      <button type="button" class="ad-btn ghost" @click="store.closeAutoDimPreview()">取消</button>
    </footer>
  </section>
</template>

<style scoped>
.ad-panel {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  width: min(560px, calc(100% - 28px));
  max-height: min(410px, 56vh);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  box-shadow: var(--shadow-lg);
  z-index: 35;
  overflow: hidden;
}
.ad-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  gap: 8px;
}
.ad-title-wrap { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ad-title-wrap strong { font-size: 12.5px; color: var(--ink); }
.ad-scope { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ad-close { border: none; background: transparent; color: var(--muted); cursor: pointer; font-size: 14px; padding: 2px 6px; border-radius: 4px; }
.ad-close:hover { background: var(--surface-hover); color: var(--ink); }
.ad-summary { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 12px; background: var(--surface-subtle); border-bottom: 1px solid var(--line); }
.pill { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 99px; }
.pill.blue { background: rgba(37, 99, 235, 0.14); color: #2563eb; }
.pill.green { background: rgba(16, 185, 129, 0.14); color: #059669; }
.pill.amber { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.ad-tip { font-size: 10.5px; color: var(--muted); margin-left: auto; }
.ad-empty { padding: 18px 14px; font-size: 12px; color: var(--muted); text-align: center; }
.ad-list { flex: 1; overflow-y: auto; padding: 8px 12px; display: flex; flex-direction: column; gap: 8px; }
.ad-grp-title { font-size: 10.5px; font-weight: 700; color: var(--muted); margin-bottom: 4px; }
.ad-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface-subtle);
  margin-bottom: 4px;
}
.ad-row.existing { opacity: 0.62; }
.ad-chk { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 600; color: var(--ink); cursor: pointer; }
.ad-meta { display: flex; align-items: center; gap: 6px; font-size: 10.5px; }
.tag { padding: 1px 6px; border-radius: 4px; font-weight: 600; }
.tag.ok { background: rgba(37, 99, 235, 0.12); color: #1d4ed8; }
.tag.existing { background: rgba(16, 185, 129, 0.14); color: #047857; }
.tag.miss { background: rgba(217, 119, 6, 0.14); color: #b45309; }
.tag.ambig { background: rgba(220, 38, 38, 0.12); color: #b91c1c; }
.ad-reason { font-size: 10.5px; color: var(--muted); }
.ad-fill { display: flex; gap: 4px; margin-top: 2px; }
.ad-fill input {
  flex: 1; height: 24px; padding: 0 6px; border: 1px solid var(--line); border-radius: 4px;
  background: var(--surface); color: var(--ink); font-size: 11px;
}
.ad-fill select {
  height: 24px; padding: 0 4px; border: 1px solid var(--line); border-radius: 4px;
  background: var(--surface); color: var(--ink); font-size: 11px;
}
.ad-foot { display: flex; align-items: center; gap: 6px; padding: 8px 12px; border-top: 1px solid var(--line); background: var(--surface); }
.ad-btn {
  height: 28px; padding: 0 11px; border: 1px solid var(--line); border-radius: 6px;
  background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; font-weight: 600; cursor: pointer;
}
.ad-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.ad-btn.ghost { margin-left: auto; background: transparent; }
.ad-btn:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
