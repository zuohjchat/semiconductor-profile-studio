<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { StudioStore } from '../state/studioStore'
import { sampler, semState } from '../state/sem'
import { distance, inside, transform, type Pair } from '../document/sem'
import { fit, simplify, trace } from '../geometry/semEdges'
import { nextUid } from '../commands/bus'

const { store } = defineProps<{ store: StudioStore }>()
const ui = store.ui
const ab = computed(() => store.activeArtboard.value)
const image = computed(() => ab.value.referenceImage!)
const vertical = ref(true), tolerance = ref(1), message = ref('')
const pair = computed(() => ui.calibratePoints.map(transform(image.value).source) as Pair)
let request = 0

function reset() {
  request++
  ui.sem = semState()
  ui.calibratePoints = []
  message.value = ''
}
watch(() => `${ab.value.id}:${ab.value.referenceImage?.imageId ?? ''}`, reset)
onUnmounted(reset)

function beginTrace() {
  reset()
  store.setTool('calibrate')
  ui.sem.mode = 'trace'
  message.value = '請在底圖上框選單一材料邊界的兩對角'
}
function report(e: unknown) { message.value = (e as Error).message }

async function generate() {
  const token = ++request, pts = pair.value
  ui.sem.raw = []; ui.sem.path = []
  try {
    if (pts.length !== 2 || !pts.every(p => inside(image.value, p)) || !distance(...pts)) throw Error('請選底圖內兩個不同端點')
    message.value = '偵測邊界中…'
    const sample = await sampler(image.value)
    if (token !== request || ui.sem.mode !== 'trace') return
    ui.sem.raw = trace(sample, pts, vertical.value)
    refine()
    message.value = '可微調簡化容差或節點後採用為卡通向量路徑'
  } catch (e) { if (token === request) report(e) }
}
watch(() => ui.calibratePoints.length, n => {
  if (ui.sem.mode !== 'trace') return
  if (n === 2) generate()
  if (n < 2 && ui.tool === 'calibrate') { request++; ui.sem.raw = []; ui.sem.path = [] }
})

function refine() { ui.sem.path = simplify(ui.sem.raw, Math.max(0, Number(tolerance.value) || 0)) }
function measureFit(circle: boolean) {
  try { message.value = fit(ui.sem.raw, circle).toFixed(2) + (circle ? ' px 半徑' : '° 相對底圖水平') }
  catch (e) { report(e) }
}
function adoptPath() {
  if (!ui.sem.path.every(p => inside(image.value, p))) return report(Error('節點超出底圖範圍'))
  const anchors = ui.sem.path.map(transform(image.value).board)
  if (store.dispatch({
    type: 'node.add',
    node: {
      id: nextUid('path'), type: 'path', name: '底圖描繪輪廓', anchors, closed: false, mat: 'oxide',
      visible: true, locked: false, roleTag: 'Free Path', provenance: { source: 'manual_trace' },
    },
  }).ok) {
    store.setTool('select')
    store.showToast('已建立可編輯向量路徑（匯出將自動剝離底圖）')
  }
}
function resize(k: number) {
  const { w, h, x, y } = image.value
  store.dispatch({ type: 'artboard.update_reference', patch: { w: w * k, h: h * k, x: x + w * (1 - k) / 2, y: y + h * (1 - k) / 2 } })
}
</script>

<template>
  <section class="sem">
    <strong>底圖輔助描圖 · {{ ab.scaleMode === 'calibrated' && ab.calibration?.revision && transform(image).reliable ? '已校正' : '示意底圖' }}</strong>
    <div>
      <button type="button" @click="resize(0.9)">底圖 −</button>
      <button type="button" @click="resize(1.1)">底圖 ＋</button>
      <label><input type="checkbox" :checked="image.distorted" @change="store.dispatch({ type: 'artboard.update_reference', patch: { distorted: !image.distorted } })">局部失真</label>
    </div>
    <div v-for="axis in (['x', 'y'] as const)" :key="axis">
      {{ axis }} <input type="range" :min="-ab.width" :max="ab.width" :value="image[axis]" @input="store.dispatch({ type: 'artboard.update_reference', patch: { [axis]: Number(($event.target as HTMLInputElement).value) } })">
    </div>
    <label><input v-model="ui.sem.preview" type="checkbox">顯示描圖輪廓預覽</label>
    <label><input v-model="vertical" type="checkbox">沿垂直方向追蹤邊界（取消為水平）</label>
    <div>
      <button type="button" @click="beginTrace">框選邊界描圖</button>
      <button v-if="ui.sem.mode === 'trace'" type="button" @click="store.setTool('select')">取消描圖</button>
    </div>
    <span role="status">{{ message }}</span>
    <template v-if="ui.sem.raw.length">
      <div>簡化 px <input v-model.number="tolerance" type="number" min="0" @change="refine"> 原始 {{ ui.sem.raw.length }} 點</div>
      <div>
        <button type="button" @click="measureFit(false)">檢視斜角</button>
        <button type="button" @click="measureFit(true)">檢視圓角</button>
      </div>
      <div v-for="(p, i) in ui.sem.path" :key="i">{{ i + 1 }} <input v-model.number="p.x" type="number"><input v-model.number="p.y" type="number"></div>
      <button type="button" @click="adoptPath">採用為可編輯卡通路徑</button>
    </template>
  </section>
</template>

<style scoped>
.sem { display: grid; gap: 6px; grid-template-columns: minmax(0, 1fr); font-size: 11px; overflow-wrap: anywhere; }
button, input { background: var(--surface-subtle); color: var(--ink); border: 1px solid var(--line); border-radius: 4px; padding: 4px; max-width: 100%; font: inherit; }
input:not([type=checkbox], [type=range]) { width: 58px; }
button { cursor: pointer; margin: 1px; }
button:hover { border-color: var(--accent); background: var(--accent-soft); }
</style>
