<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BooleanOp } from '../commands/types'
import type { ProfileNode } from '../document/types'
import type { BranchLockMode } from '../geometry/types'
import { MATERIAL_LIST, SEMICONDUCTOR_SYMBOLS, getMaterialColor } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'
import DesignCheckSection from './DesignCheckSection.vue'
import DimensionInspectorSection from './DimensionInspectorSection.vue'
import ReferenceInspector from './ReferenceInspector.vue'
import SpecInspectorSection from './SpecInspectorSection.vue'

const props = defineProps<{ store: StudioStore; timeline: ProcessTimelineState }>()

const arrayCount = ref(2)
const arrayPitch = ref(180)

const singleNode = computed<ProfileNode | null>(() => {
  if (props.store.ui.selectedIds.length !== 1) return null
  return props.store.doc.value.nodes[props.store.ui.selectedIds[0]] ?? null
})

const selectedNodes = computed<ProfileNode[]>(() =>
  props.store.ui.selectedIds
    .map((id) => props.store.doc.value.nodes[id])
    .filter((n): n is ProfileNode => Boolean(n)),
)

const canPathfinder = computed(() => {
  if (selectedNodes.value.length < 2) return false
  return selectedNodes.value.every(
    (n) => n.type === 'layer' || n.type === 'implant' || n.type === 'trench' || n.type === 'branch' || (n.type === 'path' && n.closed),
  )
})

function patchNode(id: string, patch: Partial<ProfileNode>) {
  props.store.dispatch({ type: 'node.update', id, patch })
}
function numVal(e: Event): number {
  return Number((e.target as HTMLInputElement).value)
}
function onToggleBottomEtch(id: string, checked: boolean) {
  props.store.dispatch({ type: 'trench.remove_film_region', id, region: checked ? 'bottom' : 'restore_bottom' })
}
function onBranchLock(id: string, e: Event) {
  patchNode(id, { lockMode: (e.target as HTMLSelectElement).value as BranchLockMode } as Partial<ProfileNode>)
}
function onConvertToPath(id: string) {
  const res = props.store.dispatch({ type: 'node.convert_to_path', id })
  if (res.ok) props.store.showToast('已轉為自由路徑（按 Ctrl+Z 可還原參數元件）')
}
function onPathfinder(op: BooleanOp) {
  const res = props.store.dispatch({ type: 'node.boolean', ids: [...props.store.ui.selectedIds], op })
  if (res.ok) {
    const names: Record<BooleanOp, string> = { union: '聯集', subtract: '差集挖空', intersect: '交集', exclude: '排除' }
    props.store.showToast(`Pathfinder ${names[op]} 完成（Ctrl+Z 可復原）`)
  }
}
function onSaveComponent() {
  const n = singleNode.value
  const name = n ? `${n.name} 元件` : `自訂元件 (${selectedNodes.value.length})`
  const res = props.store.dispatch({ type: 'component.save', name, ids: [...props.store.ui.selectedIds] })
  if (res.ok) props.store.showToast(`已存為個人元件「${name}」（元件庫 → 我的收藏）`)
}
function appendSymbol(sym: string) {
  const n = singleNode.value
  if (!n) return
  if (n.type === 'callout') patchNode(n.id, { text: `${n.text}${sym}` })
  else if ('label' in n) patchNode(n.id, { label: `${n.label ?? ''}${sym}` } as Partial<ProfileNode>)
  else patchNode(n.id, { name: `${n.name}${sym}` })
}
function onArrayHorizontal() {
  const res = props.store.dispatch({ type: 'node.array_horizontal', ids: [...props.store.ui.selectedIds], count: arrayCount.value, pitch: arrayPitch.value })
  if (res.ok) props.store.showToast(`已水平陣列複製 ${arrayCount.value} 組`)
}
function onMirror() {
  const res = props.store.dispatch({ type: 'node.mirror_horizontal', ids: [...props.store.ui.selectedIds] })
  if (res.ok) props.store.showToast('已沿畫板中線水平鏡射')
}
function onGroup() {
  const res = props.store.dispatch({ type: 'node.group', ids: [...props.store.ui.selectedIds] })
  if (res.ok) props.store.showToast('已建立群組')
}
function onUngroup(groupId: string) {
  const res = props.store.dispatch({ type: 'node.ungroup', groupId })
  if (res.ok) props.store.showToast('已解散群組')
}
function onAlign(mode: 'left' | 'centerX' | 'top' | 'distributeH') {
  props.store.dispatch({ type: 'node.align', ids: [...props.store.ui.selectedIds], mode })
}
function onDuplicate() {
  props.store.dispatch({ type: 'node.duplicate', ids: [...props.store.ui.selectedIds] })
}
function onDelete() {
  props.store.dispatch({ type: 'node.delete', ids: [...props.store.ui.selectedIds] })
}
</script>

<template>
  <aside
    class="insp-panel"
    :class="{ collapsed: store.ui.rightCollapsed, hud: store.ui.workspace === 'hud' }"
    aria-label="語境屬性檢查器"
  >
    <div class="panel-hdr">
      <span class="panel-title">
        <template v-if="singleNode">{{ singleNode.name }}</template>
        <template v-else-if="store.ui.selectedIds.length > 1">已選取 {{ store.ui.selectedIds.length }} 個物件</template>
        <template v-else>圖紙、底圖與出版設定</template>
      </span>
      <button type="button" class="mini-btn" title="收合屬性面板" @click="store.ui.rightCollapsed = true">›</button>
    </div>

    <div class="insp-body">
      <template v-if="store.ui.selectedIds.length === 0">
        <ReferenceInspector :store="store" />
        <DesignCheckSection :store="store" :timeline="timeline" />
      </template>

      <template v-else-if="store.ui.selectedIds.length > 1">
        <section v-if="canPathfinder" class="sec">
          <div class="sec-title">Pathfinder 布林運算 (Clipper2)</div>
          <div class="btn-grid">
            <button type="button" class="soft-btn accent-soft" @click="onPathfinder('union')">⊞ 聯集 Union</button>
            <button type="button" class="soft-btn accent-soft" @click="onPathfinder('subtract')">⊟ 差集 Subtract</button>
            <button type="button" class="soft-btn accent-soft" @click="onPathfinder('intersect')">⊠ 交集 Intersect</button>
            <button type="button" class="soft-btn accent-soft" @click="onPathfinder('exclude')">◫ 排除 Exclude</button>
          </div>
        </section>

        <section class="sec">
          <div class="sec-title">對齊與排列</div>
          <div class="btn-grid">
            <button type="button" class="soft-btn" @click="onAlign('left')">靠左對齊</button>
            <button type="button" class="soft-btn" @click="onAlign('centerX')">水平置中</button>
            <button type="button" class="soft-btn" @click="onAlign('top')">靠上對齊</button>
            <button type="button" class="soft-btn" @click="onAlign('distributeH')">水平等距</button>
          </div>
        </section>
        <section class="sec">
          <div class="sec-title">群組、自動標線與操作</div>
          <div class="btn-grid">
            <button type="button" class="soft-btn accent-soft" @click="store.openAutoDimPreview()">📐 自動標線</button>
            <button type="button" class="soft-btn" @click="onGroup">建立群組</button>
            <button type="button" class="soft-btn" @click="onSaveComponent">★ 存為我的元件</button>
            <button type="button" class="soft-btn" @click="onMirror">水平鏡射</button>
            <button type="button" class="soft-btn" @click="onDuplicate">複製 (Ctrl+D)</button>
            <button type="button" class="soft-btn danger" @click="onDelete">刪除選取</button>
          </div>
        </section>
      </template>

      <template v-else-if="singleNode">
        <section class="sec">
          <div class="sec-title">基本識別 <span>{{ singleNode.type.toUpperCase() }}</span></div>
          <div class="field-row">
            <label>名稱</label>
            <input class="txt-in" :value="singleNode.name" @change="patchNode(singleNode.id, { name: ($event.target as HTMLInputElement).value })" />
          </div>
          <div class="field-row">
            <label>消歧標籤</label>
            <input class="txt-in" :value="singleNode.roleTag ?? ''" placeholder="如 Gate / Source / Cell 1" @change="patchNode(singleNode.id, { roleTag: ($event.target as HTMLInputElement).value })" />
          </div>
          <div v-if="'label' in singleNode" class="field-row">
            <label>圖面標字</label>
            <input class="txt-in" :value="singleNode.label ?? ''" @change="patchNode(singleNode.id, { label: ($event.target as HTMLInputElement).value } as Partial<ProfileNode>)" />
          </div>
          <div v-if="singleNode.type === 'callout'" class="field-row">
            <label>標註文字</label>
            <input class="txt-in" :value="singleNode.text" @change="patchNode(singleNode.id, { text: ($event.target as HTMLInputElement).value })" />
          </div>
          <div v-if="'label' in singleNode || singleNode.type === 'callout'" class="sym-bar">
            <span class="sym-title">上下標快捷插入：</span>
            <div class="sym-chips">
              <button v-for="sym in SEMICONDUCTOR_SYMBOLS" :key="sym" type="button" class="sym-chip" :title="`插入 ${sym}`" @click="appendSymbol(sym)">{{ sym }}</button>
            </div>
          </div>
        </section>

        <section v-if="singleNode.type === 'insetZoom'" class="sec">
          <div class="sec-title">局部放大鏡設定</div>
          <div class="num-grid">
            <label class="num-box"><span>倍率</span><input type="number" step="0.2" min="1.2" max="6" :value="singleNode.zoom" @change="patchNode(singleNode.id, { zoom: numVal($event) })" /></label>
            <label class="num-box"><span>框W</span><input type="number" min="20" :value="Math.round(singleNode.w)" @change="patchNode(singleNode.id, { w: numVal($event) })" /></label>
            <label class="num-box"><span>視窗X</span><input type="number" :value="Math.round(singleNode.viewX)" @change="patchNode(singleNode.id, { viewX: numVal($event) })" /></label>
            <label class="num-box"><span>視窗Y</span><input type="number" :value="Math.round(singleNode.viewY)" @change="patchNode(singleNode.id, { viewY: numVal($event) })" /></label>
          </div>
        </section>

        <section v-if="singleNode.type === 'breakLine'" class="sec">
          <div class="sec-title">斷裂省略線</div>
          <div class="field-row">
            <label>方向</label>
            <select class="txt-in" :value="singleNode.orientation" @change="patchNode(singleNode.id, { orientation: ($event.target as HTMLSelectElement).value as 'horizontal' | 'vertical' })">
              <option value="horizontal">水平斷裂線</option>
              <option value="vertical">垂直斷裂線</option>
            </select>
          </div>
        </section>

        <section v-if="singleNode.type === 'sectionLine'" class="sec">
          <div class="sec-title">切面線 / 中心對稱線</div>
          <div class="field-row">
            <label>樣式</label>
            <select class="txt-in" :value="singleNode.kind" @change="patchNode(singleNode.id, { kind: ($event.target as HTMLSelectElement).value as 'section' | 'center' })">
              <option value="section">切面線 (B–B')</option>
              <option value="center">中心對稱線 (a–a')</option>
            </select>
          </div>
        </section>

        <section v-if="singleNode.type === 'trench'" class="sec">
          <div class="sec-title">溝槽與等厚貼壁膜</div>
          <div class="num-grid">
            <label class="num-box"><span>X</span><input type="number" :value="Math.round(singleNode.x)" @change="patchNode(singleNode.id, { x: numVal($event) })" /></label>
            <label class="num-box"><span>Y</span><input type="number" :value="Math.round(singleNode.y)" @change="patchNode(singleNode.id, { y: numVal($event) })" /></label>
            <label class="num-box"><span>W</span><input type="number" min="16" :value="Math.round(singleNode.w)" @change="patchNode(singleNode.id, { w: numVal($event) })" /></label>
            <label class="num-box"><span>H</span><input type="number" min="20" :value="Math.round(singleNode.h)" @change="patchNode(singleNode.id, { h: numVal($event) })" /></label>
            <label class="num-box"><span>斜壁</span><input type="number" min="0" :value="singleNode.taper" @change="patchNode(singleNode.id, { taper: numVal($event) })" /></label>
            <label class="num-box"><span>圓角</span><input type="number" min="0" :value="singleNode.radius" @change="patchNode(singleNode.id, { radius: numVal($event) })" /></label>
            <label class="num-box"><span>膜厚</span><input type="number" min="0" :value="singleNode.oxideThick" @change="patchNode(singleNode.id, { oxideThick: numVal($event) })" /></label>
            <label class="num-box"><span>填充%</span><input type="number" min="20" max="100" :value="Math.round(singleNode.fillHeightRatio * 100)" @change="patchNode(singleNode.id, { fillHeightRatio: numVal($event) / 100 })" /></label>
          </div>
          <label class="chk-row">
            <input type="checkbox" :checked="singleNode.bottomEtch" @change="onToggleBottomEtch(singleNode.id, ($event.target as HTMLInputElement).checked)" />
            底部局部去膜（保留兩側貼壁膜）
          </label>
          <label class="chk-row">
            <input type="checkbox" :checked="singleNode.splitPoly" @change="patchNode(singleNode.id, { splitPoly: ($event.target as HTMLInputElement).checked })" />
            Split-Gate 雙層填充（上 Gate + 下 Field Plate）
          </label>
        </section>

        <section v-if="singleNode.type === 'branch'" class="sec">
          <div class="sec-title">斜向 Branch 與鎖定條件</div>
          <div class="field-row">
            <label>鎖定條件</label>
            <select class="txt-in" :value="singleNode.lockMode" @change="onBranchLock(singleNode.id, $event)">
              <option value="fixed_length">固定長度 (Fixed Length)</option>
              <option value="fixed_tip_depth">固定末端深度 (Fixed Depth)</option>
              <option value="fixed_dx">固定水平延伸 (Fixed ΔX)</option>
              <option value="free">自由拖曳 (Free)</option>
            </select>
          </div>
          <div class="num-grid">
            <label class="num-box"><span>角度°</span><input type="number" :value="Math.round(singleNode.angleDeg)" @change="patchNode(singleNode.id, { angleDeg: numVal($event) })" /></label>
            <label class="num-box"><span>長度</span><input type="number" min="10" :value="Math.round(singleNode.length)" @change="patchNode(singleNode.id, { length: numVal($event) })" /></label>
            <label class="num-box"><span>入口W</span><input type="number" min="6" :value="singleNode.entryW" @change="patchNode(singleNode.id, { entryW: numVal($event) })" /></label>
            <label class="num-box"><span>末端W</span><input type="number" min="4" :value="singleNode.tipW" @change="patchNode(singleNode.id, { tipW: numVal($event) })" /></label>
          </div>
        </section>

        <section v-if="singleNode.type === 'layer' || singleNode.type === 'implant'" class="sec">
          <div class="sec-title">幾何尺寸</div>
          <div class="num-grid">
            <label class="num-box"><span>X</span><input type="number" :value="Math.round(singleNode.x)" @change="patchNode(singleNode.id, { x: numVal($event) })" /></label>
            <label class="num-box"><span>Y</span><input type="number" :value="Math.round(singleNode.y)" @change="patchNode(singleNode.id, { y: numVal($event) })" /></label>
            <label class="num-box"><span>W</span><input type="number" min="6" :value="Math.round(singleNode.w)" @change="patchNode(singleNode.id, { w: numVal($event) })" /></label>
            <label class="num-box"><span>H</span><input type="number" min="2" :value="Math.round(singleNode.h)" @change="patchNode(singleNode.id, { h: numVal($event) })" /></label>
          </div>
          <label v-if="singleNode.type === 'layer'" class="chk-row">
            <input type="checkbox" :checked="singleNode.thin" @change="patchNode(singleNode.id, { thin: ($event.target as HTMLInputElement).checked })" />
            標記為超薄層（支援 X 鍵薄層透視）
          </label>
        </section>

        <DimensionInspectorSection v-if="singleNode.type === 'dimension'" :store="store" :node="singleNode" />

        <SpecInspectorSection :store="store" :node="singleNode" :timeline="timeline" />
        <DesignCheckSection :store="store" :timeline="timeline" />

        <section v-if="'mat' in singleNode || 'fillMat' in singleNode" class="sec">
          <div class="sec-title">語意材料</div>
          <div class="mat-grid">
            <button
              v-for="m in MATERIAL_LIST"
              :key="m.id"
              type="button"
              class="mat-chip"
              :class="{ active: ('mat' in singleNode ? singleNode.mat : singleNode.fillMat) === m.id }"
              @click="patchNode(singleNode.id, ('mat' in singleNode ? { mat: m.id } : { fillMat: m.id }) as Partial<ProfileNode>)"
            >
              <span class="mat-dot" :style="{ background: getMaterialColor(m.id, store.doc.value.pubStyle) }" />
              <span>{{ m.short }}</span>
            </button>
          </div>
        </section>

        <section class="sec">
          <div class="sec-title">陣列、鏡射、收藏與轉換</div>
          <div class="num-grid">
            <label class="num-box"><span>組數</span><input v-model.number="arrayCount" type="number" min="1" max="12" /></label>
            <label class="num-box"><span>Pitch</span><input v-model.number="arrayPitch" type="number" step="10" /></label>
          </div>
          <div class="btn-grid">
            <button v-if="singleNode.type !== 'dimension'" type="button" class="soft-btn accent-soft" @click="store.openAutoDimPreview()">📐 自動標線</button>
            <button type="button" class="soft-btn" @click="onArrayHorizontal">水平陣列複製</button>
            <button type="button" class="soft-btn" @click="onMirror">水平鏡射</button>
            <button v-if="singleNode.type === 'trench' || singleNode.type === 'branch' || singleNode.type === 'layer' || singleNode.type === 'implant'" type="button" class="soft-btn" @click="onConvertToPath(singleNode.id)">轉自由路徑</button>
            <button v-if="singleNode.type === 'group'" type="button" class="soft-btn" @click="onUngroup(singleNode.id)">解散群組</button>
            <button type="button" class="soft-btn" @click="onSaveComponent">★ 存為我的元件</button>
            <button type="button" class="soft-btn" @click="onDuplicate">複製 (Ctrl+D)</button>
            <button type="button" class="soft-btn danger" @click="onDelete">刪除</button>
          </div>
        </section>
      </template>
    </div>
  </aside>
</template>

<style scoped>
.insp-panel { display: flex; flex-direction: column; min-height: 0; background: var(--surface); border-left: 1px solid var(--line); overflow: hidden; z-index: 20; }
.insp-panel.collapsed { display: none; }
.insp-panel.hud { position: absolute; right: 12px; top: 12px; bottom: 66px; width: 272px; border: 1px solid var(--line-strong); border-radius: 10px; box-shadow: var(--shadow-lg); }
.panel-hdr { display: flex; align-items: center; justify-content: space-between; height: 34px; padding: 0 10px; border-bottom: 1px solid var(--line); flex: none; }
.panel-title { font-size: 11.5px; font-weight: 700; color: var(--ink-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mini-btn { width: 22px; height: 22px; border: none; border-radius: 5px; background: transparent; color: var(--muted); font-size: 15px; cursor: pointer; }
.mini-btn:hover { background: var(--surface-hover); color: var(--ink); }
.insp-body { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 11px; }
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
.num-box input:focus { outline: none; }
.chk-row { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-secondary); cursor: pointer; }
.sym-bar { display: flex; flex-direction: column; gap: 4px; padding-top: 2px; }
.sym-title { font-size: 10px; color: var(--muted); }
.sym-chips { display: flex; flex-wrap: wrap; gap: 3px; }
.sym-chip { height: 22px; padding: 0 6px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface-subtle); color: var(--ink); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.sym-chip:hover { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.mat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.mat-chip { display: flex; align-items: center; gap: 5px; padding: 4px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 10.5px; cursor: pointer; }
.mat-chip.active { border-color: var(--accent); background: var(--accent-soft); font-weight: 600; }
.mat-dot { width: 10px; height: 10px; border-radius: 2px; border: 1px solid rgba(0, 0, 0, 0.25); flex: none; }
.btn-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.soft-btn { height: 27px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
.soft-btn:hover { background: var(--surface-hover); border-color: var(--line-strong); }
.soft-btn.accent-soft { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
.soft-btn.danger { color: #dc2626; }
</style>
