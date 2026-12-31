<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ProfileNode, ScaleMode } from '../document/types'
import type { BranchLockMode } from '../geometry/types'
import { MATERIAL_LIST, getMaterialColor } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const arrayCount = ref(2)
const arrayPitch = ref(180)

const singleNode = computed<ProfileNode | null>(() => {
  if (props.store.ui.selectedIds.length !== 1) return null
  return props.store.doc.value.nodes[props.store.ui.selectedIds[0]] ?? null
})

function patchNode(id: string, patch: Partial<ProfileNode>) {
  props.store.dispatch({ type: 'node.update', id, patch })
}

function numVal(e: Event): number {
  return Number((e.target as HTMLInputElement).value)
}

function onScaleMode(e: Event) {
  props.store.dispatch({
    type: 'doc.set_scale_mode',
    scaleMode: (e.target as HTMLSelectElement).value as ScaleMode,
  })
}

function onToggleBottomEtch(id: string, checked: boolean) {
  props.store.dispatch({
    type: 'trench.remove_film_region',
    id,
    region: checked ? 'bottom' : 'restore_bottom',
  })
}

function onBranchLock(id: string, e: Event) {
  patchNode(id, { lockMode: (e.target as HTMLSelectElement).value as BranchLockMode } as Partial<ProfileNode>)
}

function onConvertToPath(id: string) {
  const res = props.store.dispatch({ type: 'node.convert_to_path', id })
  if (res.ok) props.store.showToast('已轉為自由路徑（按 Ctrl+Z 可還原參數元件）')
}

function onArrayHorizontal() {
  const res = props.store.dispatch({
    type: 'node.array_horizontal',
    ids: [...props.store.ui.selectedIds],
    count: arrayCount.value,
    pitch: arrayPitch.value,
  })
  if (res.ok) props.store.showToast(`已水平陣列複製 ${arrayCount.value} 組`)
}

function onMirror() {
  const res = props.store.dispatch({
    type: 'node.mirror_horizontal',
    ids: [...props.store.ui.selectedIds],
  })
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
        <template v-else>圖紙與出版設定</template>
      </span>
      <button type="button" class="mini-btn" title="收合屬性面板" @click="store.ui.rightCollapsed = true">›</button>
    </div>

    <div class="insp-body">
      <!-- 未選取：圖紙與比例 -->
      <template v-if="store.ui.selectedIds.length === 0">
        <section class="sec">
          <div class="sec-title">比例與視圖模式</div>
          <div class="field-row">
            <label>比例模式</label>
            <select class="txt-in" :value="store.activeArtboard.value.scaleMode" @change="onScaleMode">
              <option value="schematic">示意模式 (Schematic)</option>
              <option value="calibrated">等比例校正 (μm)</option>
              <option value="engineering_schematic">工程示意（非等比例）</option>
            </select>
          </div>
          <label class="chk-row"><input v-model="store.ui.xray" type="checkbox" /> 薄層透視強化 (X)</label>
          <label class="chk-row"><input v-model="store.ui.showLegend" type="checkbox" /> 自動產生材料圖例</label>
          <label class="chk-row"><input v-model="store.ui.snap" type="checkbox" /> Smart Guides 智慧吸附</label>
        </section>

        <section class="sec">
          <div class="sec-title">專案來源 (Provenance)</div>
          <div class="prov-pill">{{ store.doc.value.provenance.source }}</div>
          <p class="muted-note">{{ store.activeArtboard.value.subtitle || '白底出版圖紙與 UI 深淺主題嚴格隔離。' }}</p>
        </section>
      </template>

      <!-- 多選 -->
      <template v-else-if="store.ui.selectedIds.length > 1">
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
          <div class="sec-title">群組與陣列</div>
          <div class="btn-grid">
            <button type="button" class="soft-btn" @click="onGroup">建立群組</button>
            <button type="button" class="soft-btn" @click="onMirror">水平鏡射</button>
            <button type="button" class="soft-btn" @click="onDuplicate">複製 (Ctrl+D)</button>
            <button type="button" class="soft-btn danger" @click="onDelete">刪除選取</button>
          </div>
        </section>
      </template>

      <!-- 單選 -->
      <template v-else-if="singleNode">
        <section class="sec">
          <div class="sec-title">基本識別 <span>{{ singleNode.type.toUpperCase() }}</span></div>
          <div class="field-row">
            <label>名稱</label>
            <input
              class="txt-in"
              :value="singleNode.name"
              @change="patchNode(singleNode.id, { name: ($event.target as HTMLInputElement).value })"
            />
          </div>
          <div class="field-row">
            <label>消歧標籤</label>
            <input
              class="txt-in"
              :value="singleNode.roleTag ?? ''"
              placeholder="如 Gate / Source / Cell 1"
              @change="patchNode(singleNode.id, { roleTag: ($event.target as HTMLInputElement).value })"
            />
          </div>
          <div v-if="'label' in singleNode" class="field-row">
            <label>圖面標字</label>
            <input
              class="txt-in"
              :value="singleNode.label ?? ''"
              @change="patchNode(singleNode.id, { label: ($event.target as HTMLInputElement).value } as Partial<ProfileNode>)"
            />
          </div>
          <div v-if="singleNode.type === 'callout'" class="field-row">
            <label>標註文字</label>
            <input
              class="txt-in"
              :value="singleNode.text"
              @change="patchNode(singleNode.id, { text: ($event.target as HTMLInputElement).value })"
            />
          </div>
        </section>

        <!-- Trench 專屬參數 -->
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

        <!-- Branch 專屬參數（含 4 種鎖定條件） -->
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

        <!-- Layer / Implant 尺寸 -->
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

        <!-- 材料語意選取 -->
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

        <!-- 陣列、鏡射與轉自由路徑 -->
        <section class="sec">
          <div class="sec-title">陣列、鏡射與轉換</div>
          <div class="num-grid">
            <label class="num-box"><span>組數</span><input v-model.number="arrayCount" type="number" min="1" max="12" /></label>
            <label class="num-box"><span>Pitch</span><input v-model.number="arrayPitch" type="number" step="10" /></label>
          </div>
          <div class="btn-grid">
            <button type="button" class="soft-btn" @click="onArrayHorizontal">水平陣列複製</button>
            <button type="button" class="soft-btn" @click="onMirror">水平鏡射</button>
            <button
              v-if="singleNode.type === 'trench' || singleNode.type === 'branch' || singleNode.type === 'layer' || singleNode.type === 'implant'"
              type="button"
              class="soft-btn"
              @click="onConvertToPath(singleNode.id)"
            >轉自由路徑</button>
            <button v-if="singleNode.type === 'group'" type="button" class="soft-btn" @click="onUngroup(singleNode.id)">解散群組</button>
            <button type="button" class="soft-btn" @click="onDuplicate">複製 (Ctrl+D)</button>
            <button type="button" class="soft-btn danger" @click="onDelete">刪除</button>
          </div>
        </section>
      </template>
    </div>
  </aside>
</template>

<style scoped>
.insp-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--surface);
  border-left: 1px solid var(--line);
  overflow: hidden;
  z-index: 20;
}
.insp-panel.collapsed { display: none; }
.insp-panel.hud {
  position: absolute;
  right: 12px;
  top: 12px;
  bottom: 66px;
  width: 272px;
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  box-shadow: var(--shadow-lg);
}
.panel-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 34px;
  padding: 0 10px;
  border-bottom: 1px solid var(--line);
  flex: none;
}
.panel-title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mini-btn {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: 15px;
  cursor: pointer;
}
.mini-btn:hover { background: var(--surface-hover); color: var(--ink); }
.insp-body {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.sec {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}
.sec:last-child { border-bottom: none; }
.sec-title {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--muted);
  letter-spacing: 0.04em;
  display: flex;
  justify-content: space-between;
}
.field-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
}
.field-row label { font-size: 11.5px; color: var(--ink-secondary); }
.txt-in {
  width: 100%;
  height: 26px;
  padding: 0 7px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--ink);
  font-size: 11.5px;
}
.num-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.num-box {
  display: flex;
  align-items: center;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  padding: 0 6px;
  height: 26px;
  gap: 4px;
}
.num-box span { font-size: 10px; color: var(--muted); font-weight: 600; flex: none; }
.num-box input {
  width: 100%;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 11.5px;
  font-family: var(--font-mono);
  text-align: right;
}
.num-box input:focus { outline: none; }
.chk-row { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ink-secondary); cursor: pointer; }
.mat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.mat-chip {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--ink);
  font-size: 10.5px;
  cursor: pointer;
}
.mat-chip.active { border-color: var(--accent); background: var(--accent-soft); font-weight: 600; }
.mat-dot { width: 10px; height: 10px; border-radius: 2px; border: 1px solid rgba(0, 0, 0, 0.25); flex: none; }
.btn-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.soft-btn {
  height: 27px;
  padding: 0 7px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--ink);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.soft-btn:hover { background: var(--surface-hover); border-color: var(--line-strong); }
.soft-btn.danger { color: #dc2626; }
.prov-pill {
  display: inline-block;
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-family: var(--font-mono);
}
.muted-note { margin: 0; font-size: 11px; color: var(--muted); line-height: 1.5; }
</style>
