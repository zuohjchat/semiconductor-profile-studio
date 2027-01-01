<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import type { StudioStore } from '../state/studioStore'
import { sampler, semState } from '../state/sem'
import { distance, inside, transform, reading, recipe, deviation, fitTrenchFromLines, type Line, type Pair } from '../document/sem'
import { fit, locate, search, trace, simplify, type Draft } from '../geometry/semEdges'
import { nextUid } from '../commands/bus'

const {store}=defineProps<{store:StudioStore}>()
const ui=store.ui
const ab=computed(()=>store.activeArtboard.value)
const image=computed(()=>ab.value.referenceImage!)
const lines=computed(()=>(ab.value.semLines??[]).filter(l=>l.imageId===image.value.imageId))
const kinds=['Trench Depth','Top CD','Bottom CD','Sidewall Oxide','Bottom Oxide','Layer Thickness','Step Height']
const kind=ref(kinds[0]), label=ref('D1'), radius=ref(6), name=ref('Benchmark 1')
const vertical=ref(true), tolerance=ref(1), message=ref(''), matched=ref(false)
const specIndex=ref(-1)
const specs=computed(()=>store.activeNodes.value.flatMap(n=>Object.entries(n.specs??{}).map(([key,s])=>({node:n.id,key,title:n.name+' / '+key,s}))))
const modes:Record<string,string>={manual:'手拉',snap:'吸附',trace:'框選描圖',save:'存地標',reuse:'重定位'}
const pair=computed(()=>ui.calibratePoints.map(transform(image.value).source) as Pair)
let request=0
function reset() {
  request++
  ui.sem=semState()
  ui.calibratePoints=[]
  message.value=''
}
watch(() => `${ab.value.id}:${ab.value.referenceImage?.imageId ?? ''}`, reset)
onUnmounted(reset)
function begin(mode:string) {
  reset()
  store.setTool('calibrate')
  ui.sem.mode=mode
  message.value=['save','reuse'].includes(mode)?'請點兩個同名地標，順序須一致':mode==='trace'?'框選單一邊界的兩對角':'沿量測方向拖曳或點兩端'
}
function report(e:unknown) { message.value=(e as Error).message }
async function generate() {
  const token=++request, pts=pair.value, mode=ui.sem.mode
  ui.sem.drafts=[]; ui.sem.raw=[]; ui.sem.path=[]
  try {
    if (pts.length!==2 || !pts.every(p=>inside(image.value,p)) || !distance(...pts)) throw Error('請選圖內兩個不同端點')
    const [a,b]=pts
    if (mode==='manual') {
      ui.sem.drafts=[{a,b,label:label.value,kind:kind.value,manual:true,selected:true}]
    } else if (mode==='save') {
      if (!(radius.value>=2 && radius.value<=128)) throw Error('搜尋半徑限 2–128 px')
      const benchmark=recipe(name.value,lines.value,pts,radius.value)
      if (store.dispatch({type:'sem.benchmark',benchmark}).ok) store.setTool('select')
      return
    } else {
      message.value='讀取原圖…'
      const sample=await sampler(image.value)
      if (token!==request || ui.sem.mode!==mode) return
      if (mode==='trace') {
        ui.sem.raw=trace(sample,pts,vertical.value)
        refine()
      } else if (mode==='reuse' && ab.value.benchmark) ui.sem.drafts=locate(sample,ab.value.benchmark,pts)
      else ui.sem.drafts=[search(sample,pts,radius.value,label.value,kind.value)]
    }
    message.value='請核對候選後採用'
  } catch(e) { if (token===request) report(e) }
}
watch(()=>ui.calibratePoints.length,n=>{
  if (ui.sem.mode==='calibrate') return
  if (n===2 && ui.sem.mode!=='save') generate()
  if (n<2 && ui.tool==='calibrate') {request++;ui.sem.drafts=[];ui.sem.raw=[];ui.sem.path=[]}
})
function refine() { ui.sem.path=simplify(ui.sem.raw,Math.max(0,Number(tolerance.value)||0)) }
function measureFit(circle:boolean) {
  try { message.value=fit(ui.sem.raw,circle).toFixed(2)+(circle?' px 半徑':'° 相對原圖水平') }
  catch(e) { report(e) }
}
function adoptPath() {
  if (!ui.sem.path.every(p=>inside(image.value,p))) return report(Error('節點超出影像'))
  const anchors=ui.sem.path.map(transform(image.value).board)
  if (store.dispatch({type:'node.add',node:{
    id:nextUid('path'),type:'path',name:'SEM 輪廓',anchors,closed:false,mat:'oxide',visible:true,
    locked:false,roleTag:'Free Path',provenance:{source:'manual_trace'},
  }}).ok) store.setTool('select')
}
function adjust(d:Draft) { d.manual=true; d.warning=undefined }
function accept() {
  const spec=specs.value[specIndex.value]
  const selected=ui.sem.drafts.filter(d=>d.selected&&!d.warning)
  const accepted:Line[]=selected.map(d=>({
    id:crypto.randomUUID(),imageId:image.value.imageId!,revision:ab.value.calibration?.revision,
    a:d.a,b:d.b,label:d.label,kind:d.kind,unit:'nm',method:d.manual?'manual':'snap',
    spec:spec && ui.sem.mode!=='reuse'?{node:spec.node,key:spec.key,matched:matched.value}:undefined,
  }))
  const pending=ui.sem.drafts.filter(d=>!selected.includes(d))
  if (!store.dispatch({type:'sem.accept',lines:accepted}).ok) return
  store.setTool('select')
  if (pending.length) {
    ui.sem.mode='reuse'
    ui.sem.drafts=pending
  }
  matched.value=false
  specIndex.value=-1
}
function summary(l:Line) {
  const nm=reading(ab.value,l)
  if (nm===undefined) return distance(l.a,l.b).toFixed(2)+' px'
  const s=specs.value.find(i=>i.node===l.spec?.node && i.key===l.spec.key)
  const diff=s && deviation(nm,s.s,!!l.spec?.matched)
  let text=nm.toFixed(2)+' nm'
  if (diff) {
    if (diff.delta!==undefined) text+=' Δ '+(diff.delta>0?'+':'')+diff.delta.toFixed(2)
    if (diff.above) text+=' 超上限 '+diff.above.toFixed(2)
    if (diff.below) text+=' 低於下限 '+diff.below.toFixed(2)
  } else if (l.spec) text+=' 規格待核對'
  return text
}
const canFitTrench = computed(() => Boolean(fitTrenchFromLines(ab.value, 'preview')))
function adoptTrench() {
  const node = fitTrenchFromLines(ab.value, nextUid('tr'))
  if (!node) return report(Error('需有已確認之 Trench Depth 與 Top CD 且影像未失真才能擬合溝槽'))
  if (store.dispatch({ type: 'node.add', node }).ok) {
    store.setTool('select')
    store.showToast('已由確認之 SEM 量測線建立可編輯溝槽（Ctrl+Z 可復原）')
  }
}
function resize(k:number) {
  const {w,h,x,y}=image.value
  store.dispatch({type:'artboard.update_reference',patch:{w:w*k,h:h*k,x:x+w*(1-k)/2,y:y+h*(1-k)/2}})
}
</script>

<template>
  <section class="sem">
    <strong>SEM · {{ab.scaleMode==='calibrated' && ab.calibration?.revision && transform(image).reliable?'已校正':'僅像素'}}</strong>
    <div><button @click="resize(.9)">底圖 −</button> <button @click="resize(1.1)">底圖 ＋</button>
      <label><input type="checkbox" :checked="image.distorted" @change="store.dispatch({type:'artboard.update_reference',patch:{distorted:!image.distorted}})">局部失真</label></div>
    <div v-for="axis in (['x','y'] as const)" :key="axis">{{axis}} <input type="range" :min="-ab.width" :max="ab.width" :value="image[axis]" @input="store.dispatch({type:'artboard.update_reference',patch:{[axis]:Number(($event.target as HTMLInputElement).value)}})"></div>
    <div><label><input v-model="ui.sem.lines" type="checkbox">正式線</label> <label><input v-model="ui.sem.preview" type="checkbox">候選</label></div>
    <select v-model="kind" aria-label="量測類型" @change="label=['D1','W1','W2','T1','T2','L1','H1'][kinds.indexOf(kind)]">
      <option v-for="k in kinds" :key="k">{{k}}</option>
    </select>
    <div>位置 <input v-model="label" maxlength="40"> ± <input v-model.number="radius" type="number" min="2" max="128"> px</div>
    <select v-model.number="specIndex" aria-label="設計規格" @change="matched=false">
      <option :value="-1">不綁規格</option><option v-for="(s,i) in specs" :key="i" :value="i">{{s.title}}</option>
    </select>
    <label v-if="specIndex>=0"><input v-model="matched" type="checkbox">位置、切面與物理量一致</label>
    <label><input v-model="vertical" type="checkbox">描圖沿垂直方向取樣（取消為水平）</label>
    <div>Benchmark <input v-model="name"> {{ab.benchmark?.name}} {{ab.benchmark?.items.length}}</div>
    <div><button v-for="(title,mode) in modes" :key="mode" :disabled="(mode==='reuse'&&!ab.benchmark)||(mode==='save'&&!lines.length)" @click="begin(mode)">{{title}}</button></div>
    <span role="status">{{message}}</span>
    <button v-if="pair.length===2 && ui.sem.mode!=='calibrate'" @click="generate">{{ui.sem.mode==='save'?'確認保存本圖全部正式線的方式':'重新搜尋'}}</button>
    <template v-if="ui.sem.raw.length">
      <div>簡化 px <input v-model.number="tolerance" type="number" min="0" @change="refine"> 原始 {{ui.sem.raw.length}} 點</div>
      <div><button @click="measureFit(false)">擬合斜角</button><button @click="measureFit(true)">擬合圓角</button></div>
      <div v-for="(p,i) in ui.sem.path" :key="i">{{i+1}} <input v-model.number="p.x" type="number"><input v-model.number="p.y" type="number"></div>
      <button @click="adoptPath">採用為可編輯路徑</button>
    </template>
    <template v-if="ui.sem.drafts.length">
      <b>候選 {{ui.sem.drafts.length}} · 待修 {{ui.sem.drafts.filter(d=>d.warning).length}}</b>
      <div v-for="(d,i) in ui.sem.drafts" :key="i">
        <label><input v-model="d.selected" type="checkbox" :disabled="!!d.warning">{{d.label}} {{d.kind}} {{d.warning}}</label>
        <div v-for="(p,j) in [d.a,d.b]" :key="j">{{j?'B':'A'}}
          <input v-model.number="p.x" type="number" @input="adjust(d)"><input v-model.number="p.y" type="number" @input="adjust(d)">
        </div>
      </div>
      <button :disabled="!ui.sem.drafts.some(d=>d.selected&&!d.warning)" @click="accept">採用勾選</button>
    </template>
    <button v-if="ui.sem.mode!=='calibrate'" @click="store.setTool('select')">捨棄候選</button>
    <button v-if="canFitTrench" type="button" @click="adoptTrench">依量測擬合溝槽</button>
    <button v-for="l in lines" :key="l.id" :class="{focus:ui.sem.focus===l.id}" @click="ui.sem.focus=l.id">{{l.label}} · {{summary(l)}}</button>
    <details v-if="ab.semLines?.length"><summary>位置、來源與歷史（舊圖待核對）</summary>
      <div v-for="l in ab.semLines" :key="l.id">{{l.label}} {{l.kind}} {{l.method}} {{l.imageId===image.imageId?'本圖':'舊圖'}} {{l.a}} → {{l.b}}
        <span v-for="(h,i) in l.history" :key="i">歷史 {{h.value}} nm </span>
      </div>
    </details>
  </section>
</template>

<style scoped>
.sem{display:grid;gap:6px;grid-template-columns:minmax(0,1fr);font-size:11px;overflow-wrap:anywhere}
button,select,input{background:var(--surface-subtle);color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:4px;max-width:100%;font:inherit}
input:not([type=checkbox],[type=range]){width:58px}
button{cursor:pointer;margin:1px}
button:disabled{opacity:.45}
button:hover,.focus{border-color:var(--accent);background:var(--accent-soft)}
</style>
