<script setup lang="ts">
import SemPanel from './SemPanel.vue'
import SemExport from './SemExport.vue'
import { loadReference } from '../state/sem'
import { transform, type Pair } from '../document/sem'
import { computed, ref } from 'vue'
import type { ScaleMode } from '../document/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const calibDist = ref(2.0)
const calibUnit = ref<'um' | 'nm'>('um')
const calibTargetMode = ref<'calibrated' | 'engineering_schematic'>('calibrated')
const refImg = computed(() => props.store.activeArtboard.value.referenceImage ?? null)

function numVal(e: Event): number {
  return Number((e.target as HTMLInputElement).value)
}

function onScaleMode(e: Event) {
  props.store.dispatch({
    type: 'doc.set_scale_mode',
    scaleMode: (e.target as HTMLSelectElement).value as ScaleMode,
  })
}

function onAutoTidy() {
  const res = props.store.dispatch({ type: 'doc.auto_tidy' })
  if (res.ok) props.store.showToast('已完成圖面整理：統一標註排版、文字避讓與更新自動圖例')
}

function onUploadReference(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  loadReference(props.store,file)
  ;(e.target as HTMLInputElement).value = ''
}

function patchReference(patch: Record<string, unknown>) {
  props.store.dispatch({ type: 'artboard.update_reference', patch })
}

function removeReference() {
  props.store.dispatch({ type: 'artboard.set_reference', reference: null })
  props.store.showToast('已移除參考底圖')
}

function startTwoPointCalibrate() {
  props.store.ui.calibratePoints = []
  props.store.setTool('select')
  props.store.setTool('calibrate')
  props.store.showToast('請在畫布上依序點擊兩個已知距離端點進行比例校正')
}

function applyCalibration() {
  const pts = props.store.ui.calibratePoints
  if (pts.length < 2 || calibDist.value <= 0) return
  const pxDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
  const um = calibUnit.value === 'nm' ? calibDist.value / 1000 : calibDist.value
  const pxPerUm = pxDist / um
  const res = props.store.dispatch({
    type: 'artboard.calibrate_scale',
    points: refImg.value?.imageId ? pts.map(transform(refImg.value).source) as Pair : undefined,
    length: calibDist.value,
    pxPerUm,
    unit: calibUnit.value,
    scaleMode: calibTargetMode.value,
  })
  if (res.ok) {
    props.store.ui.calibratePoints = []
    props.store.setTool('select')
    props.store.showToast(`比例校正完成：1 μm = ${pxPerUm.toFixed(1)} px`)
  }
}
</script>

<template>
  <section class="sec">
    <div class="sec-title">比例與出版整理</div>
    <div class="field-row">
      <label>比例模式</label>
      <select class="txt-in" :value="store.activeArtboard.value.scaleMode" @change="onScaleMode">
        <option value="schematic">示意模式 (Schematic)</option>
        <option value="calibrated">等比例校正 (μm)</option>
        <option value="engineering_schematic">工程示意（非等比例）</option>
      </select>
    </div>
    <div v-if="store.activeArtboard.value.calibration" class="calib-badge">
      畫板比例：{{ store.activeArtboard.value.calibration.pxPerUm.toFixed(1) }} px / μm
    </div>
    <button type="button" class="soft-btn accent-soft" @click="onAutoTidy">✨ 一鍵整理圖面 (Auto-Tidy)</button>
    <label class="chk-row"><input v-model="store.ui.xray" type="checkbox" /> 薄層透視強化 (X)</label>
    <label class="chk-row"><input v-model="store.ui.showLegend" type="checkbox" /> 自動產生材料圖例</label>
    <label class="chk-row"><input v-model="store.ui.snap" type="checkbox" /> Smart Guides 智慧吸附</label>
  </section>

  <section class="sec">
    <div class="sec-title">參考底圖與舊圖重建</div>
    <label class="soft-btn upload-btn">
      📷 上傳底圖 (PNG / JPG) 或直接 Ctrl+V 貼上
      <input type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onUploadReference" />
    </label>
    <template v-if="refImg">
      <div class="field-row">
        <label>比對檢視</label>
        <select v-model="store.ui.traceCompareMode" class="txt-in">
          <option value="overlay">疊合透明度 (Overlay)</option>
          <option value="split">左右滑動捲簾 (Split)</option>
          <option value="flash">快速閃切 (按 \ 鍵)</option>
        </select>
      </div>
      <div v-if="store.ui.traceCompareMode === 'split'" class="field-row">
        <label>捲簾位置</label>
        <input v-model.number="store.ui.splitRatio" type="range" min="0.05" max="0.95" step="0.01" />
      </div>
      <div class="field-row">
        <label>透明度 {{ Math.round(refImg.opacity * 100) }}%</label>
        <input type="range" min="0" max="1" step="0.05" :value="refImg.opacity" @input="patchReference({ opacity: numVal($event) })" />
      </div>
      <div class="field-row">
        <label>旋轉 {{ refImg.rotation }}°</label>
        <input type="range" min="-180" max="180" step="1" :value="refImg.rotation" @input="patchReference({ rotation: numVal($event) })" />
      </div>
      <div class="btn-grid">
        <button type="button" class="soft-btn" @click="patchReference({ visible: !refImg.visible })">
          {{ refImg.visible ? '隱藏底圖' : '顯示底圖' }}
        </button>
        <button type="button" class="soft-btn" @click="patchReference({ locked: !refImg.locked })">
          {{ refImg.locked ? '🔓 解鎖底圖' : '🔒 鎖定底圖' }}
        </button>
        <button type="button" class="soft-btn" @click="startTwoPointCalibrate">📏 兩點比例校正</button>
        <button type="button" class="soft-btn danger" @click="removeReference">移除底圖</button>
      </div>
    </template>

    <div v-if="store.ui.sem.mode === 'calibrate' && store.ui.calibratePoints.length === 2" class="calib-box">
      <div class="sec-title">輸入兩點實際距離</div>
      <div class="num-grid">
        <label class="num-box"><span>距離</span><input v-model.number="calibDist" type="number" step="0.1" min="0.01" /></label>
        <select v-model="calibUnit" class="txt-in">
          <option value="um">μm</option>
          <option value="nm">nm</option>
        </select>
      </div>
      <select v-model="calibTargetMode" class="txt-in">
        <option value="calibrated">切換為 calibrated (等比例)</option>
        <option value="engineering_schematic">切換為 engineering_schematic</option>
      </select>
      <p v-if="refImg?.imageId" class="muted-note">按下後將依新比例重算本圖 {{ store.activeArtboard.value.semLines?.filter(l=>l.imageId===refImg?.imageId).length ?? 0 }} 筆，原值留存。</p>
      <button type="button" class="soft-btn accent-soft" @click="applyCalibration">套用比例校正</button>
    </div>
    <template v-if="refImg?.imageId">
      <SemPanel :store="store" />
      <SemExport :store="store" />
    </template>
    <p v-else-if="refImg" class="muted-note">舊底圖缺來源尺寸，請重新載入後校正。</p>
  </section>

  <section class="sec">
    <div class="sec-title">專案來源 (Provenance)</div>
    <div class="prov-pill">{{ store.doc.value.provenance.source }}</div>
    <p class="muted-note">{{ store.activeArtboard.value.subtitle || '白底出版圖紙與 UI 深淺主題嚴格隔離。' }}</p>
  </section>
</template>

<style scoped>
.sec { display: flex; flex-direction: column; gap: 7px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
.sec:last-child { border-bottom: none; }
.sec-title { font-size: 10.5px; font-weight: 700; color: var(--muted); letter-spacing: 0.04em; display: flex; justify-content: space-between; }
.field-row { display: grid; grid-template-columns: 70px minmax(0, 1fr); align-items: center; gap: 6px; }
.field-row label { font-size: 11px; color: var(--ink-secondary); }
.txt-in { width: 100%; height: 26px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; }
.num-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.num-box { display: flex; align-items: center; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); padding: 0 6px; height: 26px; gap: 4px; }
.num-box span { font-size: 10px; color: var(--muted); font-weight: 600; flex: none; }
.num-box input { width: 100%; min-width: 0; border: none; background: transparent; color: var(--ink); font-size: 11.5px; font-family: var(--font-mono); text-align: right; }
.chk-row { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-secondary); cursor: pointer; }
.btn-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.soft-btn { height: 27px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
.soft-btn:hover { background: var(--surface-hover); border-color: var(--line-strong); }
.soft-btn.accent-soft { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
.soft-btn.danger { color: #dc2626; }
.upload-btn { width: 100%; font-size: 11px; }
.calib-badge { font-size: 10.5px; font-family: var(--font-mono); padding: 3px 7px; border-radius: 5px; background: var(--accent-soft); color: var(--accent); }
.calib-box { display: flex; flex-direction: column; gap: 6px; padding: 8px; border: 1px dashed var(--accent); border-radius: 6px; background: var(--surface-subtle); }
.prov-pill { display: inline-block; align-self: flex-start; padding: 2px 8px; border-radius: 99px; background: var(--accent-soft); color: var(--accent); font-size: 11px; font-family: var(--font-mono); }
.muted-note { margin: 0; font-size: 11px; color: var(--muted); line-height: 1.5; }
</style>
