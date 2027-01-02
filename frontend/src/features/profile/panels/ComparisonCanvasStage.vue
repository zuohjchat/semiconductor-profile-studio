<script setup lang="ts">
import { computed, ref } from 'vue'
import { getNodeBounds } from '../commands/operations'
import type { CompareViewMode, NodeDiffEntry } from '../comparison/types'
import type { ProfileNode } from '../document/types'
import { getMaterialFill, type PublicationStyle } from '../materials/catalog'
import type { StepCheckpointSnapshot } from '../process/types'

const props = defineProps<{
  baselineSnapshot: StepCheckpointSnapshot
  compareSnapshot: StepCheckpointSnapshot
  baselineLabel: string
  compareLabel: string
  nodeDiffs: NodeDiffEntry[]
  viewMode: CompareViewMode
  pubStyle: PublicationStyle
  artboardWidth: number
  artboardHeight: number
  focusedNodeId: string | null
}>()

const emit = defineEmits<{
  (e: 'focus-node', nodeId: string): void
}>()

const zoom = ref(1)
const panX = ref(0)
const panY = ref(0)
const curtainPct = ref(50)
const originalSide = ref<'baseline' | 'compare'>('compare')
const draggingPan = ref(false)
const draggingCurtain = ref(false)
const lastPt = ref({ x: 0, y: 0 })
const stageEl = ref<HTMLElement>()
const exportSvgRef = ref<SVGSVGElement>()

const diffById = computed(() => {
  const m = new Map<string, NodeDiffEntry>()
  for (const d of props.nodeDiffs) m.set(d.nodeId, d)
  return m
})

function resetView() {
  zoom.value = 1
  panX.value = 0
  panY.value = 0
}

function zoomBy(factor: number) {
  zoom.value = Math.max(0.35, Math.min(4, Number((zoom.value * factor).toFixed(2))))
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  zoomBy(e.deltaY < 0 ? 1.12 : 0.89)
}

function onPanDown(e: PointerEvent) {
  if (draggingCurtain.value) return
  if (e.button !== 0 && e.button !== 1) return
  draggingPan.value = true
  lastPt.value = { x: e.clientX, y: e.clientY }
  ;(e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId)
}

function onPanMove(e: PointerEvent) {
  if (draggingCurtain.value && stageEl.value) {
    const rect = stageEl.value.getBoundingClientRect()
    curtainPct.value = Math.max(2, Math.min(98, ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100))
    return
  }
  if (!draggingPan.value) return
  panX.value += (e.clientX - lastPt.value.x) / zoom.value
  panY.value += (e.clientY - lastPt.value.y) / zoom.value
  lastPt.value = { x: e.clientX, y: e.clientY }
}

function onPanUp() {
  draggingPan.value = false
  draggingCurtain.value = false
}

function startCurtainDrag(e: PointerEvent) {
  e.stopPropagation()
  draggingCurtain.value = true
  ;(e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId)
}

function visibleNodes(snap: StepCheckpointSnapshot): ProfileNode[] {
  return snap.nodeIds
    .map((id) => snap.nodes[id])
    .filter((n): n is ProfileNode => Boolean(n && n.visible !== false && n.provenance?.source !== 'ai_candidate'))
}

function nodeFill(n: ProfileNode): string {
  if (n.type === 'layer' || n.type === 'path' || n.type === 'implant') return getMaterialFill(n.mat, props.pubStyle)
  if (n.type === 'trench' || n.type === 'branch') return getMaterialFill(n.fillMat, props.pubStyle)
  return '#cbd5e1'
}

function nodeStroke(_n: ProfileNode): string {
  return props.pubStyle === 'monochrome' ? '#1e293b' : '#334155'
}

function diffOutlineColor(id: string): string | null {
  const d = diffById.value.get(id)
  if (!d || d.status === 'unchanged' || d.status === 'style_only') return null
  if (d.status === 'added') return '#10b981'
  if (d.status === 'removed') return '#ef4444'
  if (d.status === 'material_changed') return '#8b5cf6'
  return '#f59e0b'
}

function diffBadgeGlyph(id: string): string {
  const d = diffById.value.get(id)
  if (!d) return ''
  if (d.status === 'added') return '＋'
  if (d.status === 'removed') return '−'
  if (d.status === 'material_changed') return '◈'
  if (d.status === 'geometry_changed' || d.status === 'engineering_changed') return 'Δ'
  return ''
}

function trenchPoints(n: Extract<ProfileNode, { type: 'trench' }>): string {
  const t = Math.min(n.taper ?? 0, n.w * 0.4)
  return `${n.x},${n.y} ${n.x + n.w},${n.y} ${n.x + n.w - t},${n.y + n.h} ${n.x + t},${n.y + n.h}`
}

function pathData(n: Extract<ProfileNode, { type: 'path' }>): string {
  if (!n.anchors?.length) return ''
  const parts = n.anchors.map((a, i) => `${i === 0 ? 'M' : 'L'}${a.x},${a.y}`)
  return n.closed ? `${parts.join(' ')} Z` : parts.join(' ')
}

function nodeRect(n: ProfileNode) {
  return getNodeBounds(n) ?? { x: 0, y: 0, w: 0, h: 0 }
}

const transformStr = computed(() => `translate(${panX.value} ${panY.value}) scale(${zoom.value})`)

function getComparisonSvgMarkup(): { svg: string; width: number; height: number } | null {
  const gap = 36
  const w = props.artboardWidth * 2 + gap
  const h = props.artboardHeight + 48
  const el = exportSvgRef.value
  if (!el) return null
  const clone = el.cloneNode(true) as SVGSVGElement
  clone.setAttribute('viewBox', `0 0 ${w} ${h}`)
  clone.setAttribute('width', String(w))
  clone.setAttribute('height', String(h))
  return { svg: new XMLSerializer().serializeToString(clone), width: w, height: h }
}

defineExpose({ resetView, zoomBy, getComparisonSvgMarkup, zoom })
</script>

<template>
  <div
    ref="stageEl"
    class="cmp-stage"
    @wheel="onWheel"
    @pointerdown="onPanDown"
    @pointermove="onPanMove"
    @pointerup="onPanUp"
    @pointercancel="onPanUp"
  >
    <!-- Floating view controls -->
    <div class="cmp-stage-hud">
      <button type="button" class="hud-btn" title="縮小" @click.stop="zoomBy(0.85)">−</button>
      <span class="hud-zoom">{{ Math.round(zoom * 100) }}%</span>
      <button type="button" class="hud-btn" title="放大" @click.stop="zoomBy(1.18)">＋</button>
      <button type="button" class="hud-btn" title="重設視野" @click.stop="resetView">Fit</button>
      <template v-if="viewMode === 'original'">
        <span class="hud-sep" />
        <button type="button" class="hud-btn" :class="{ active: originalSide === 'baseline' }" @click.stop="originalSide = 'baseline'">基準原圖</button>
        <button type="button" class="hud-btn" :class="{ active: originalSide === 'compare' }" @click.stop="originalSide = 'compare'">比較原圖</button>
      </template>
      <template v-if="viewMode === 'curtain'">
        <span class="hud-sep" />
        <span class="hud-zoom">捲簾 {{ Math.round(curtainPct) }}%</span>
      </template>
    </div>

    <!-- Mode 1: Side-by-Side Synchronized -->
    <div v-if="viewMode === 'side_by_side'" class="cmp-split-grid">
      <div class="cmp-pane">
        <div class="cmp-pane-hdr base">
          <span class="pill-dot base" />
          <strong>Baseline</strong>
          <span class="pane-lbl">{{ baselineLabel }}</span>
        </div>
        <svg class="cmp-svg" :viewBox="`0 0 ${artboardWidth} ${artboardHeight}`">
          <g :transform="transformStr">
            <rect x="0" y="0" :width="artboardWidth" :height="artboardHeight" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
            <g v-for="n in visibleNodes(baselineSnapshot)" :key="n.id" class="cmp-node" @click.stop="emit('focus-node', n.id)">
              <rect v-if="n.type === 'layer' || n.type === 'implant'" :x="n.x" :y="n.y" :width="n.w" :height="n.h" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1" :fill-opacity="n.type === 'implant' ? 0.45 : 0.92" />
              <polygon v-else-if="n.type === 'trench'" :points="trenchPoints(n)" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <path v-else-if="n.type === 'path'" :d="pathData(n)" :fill="n.closed ? nodeFill(n) : 'none'" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <g v-else-if="n.type === 'dimension'">
                <line :x1="n.x1" :y1="n.y1" :x2="n.x2" :y2="n.y2" stroke="#1e293b" stroke-width="1" />
                <text :x="n.labelX ?? (n.x1 + n.x2) / 2" :y="n.labelY ?? (n.y1 + n.y2) / 2 - 4" font-size="11" fill="#0f172a" text-anchor="middle">{{ n.label }}</text>
              </g>
              <text v-if="n.type === 'layer' && n.label" :x="n.x + 8" :y="n.y + Math.min(n.h - 4, 15)" font-size="10.5" fill="#0f172a" font-weight="600">{{ n.label }}</text>
              <rect
                v-if="diffOutlineColor(n.id) || focusedNodeId === n.id"
                :x="nodeRect(n).x - 2" :y="nodeRect(n).y - 2" :width="nodeRect(n).w + 4" :height="nodeRect(n).h + 4"
                fill="none"
                :stroke="focusedNodeId === n.id ? '#2563eb' : (diffOutlineColor(n.id) ?? '#f59e0b')"
                :stroke-width="focusedNodeId === n.id ? 2.6 : 1.8"
                :stroke-dasharray="diffById.get(n.id)?.status === 'removed' ? '6 3' : undefined"
              />
            </g>
          </g>
        </svg>
      </div>

      <div class="cmp-pane">
        <div class="cmp-pane-hdr cmp">
          <span class="pill-dot cmp" />
          <strong>Compare</strong>
          <span class="pane-lbl">{{ compareLabel }}</span>
        </div>
        <svg class="cmp-svg" :viewBox="`0 0 ${artboardWidth} ${artboardHeight}`">
          <g :transform="transformStr">
            <rect x="0" y="0" :width="artboardWidth" :height="artboardHeight" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
            <g v-for="n in visibleNodes(compareSnapshot)" :key="n.id" class="cmp-node" @click.stop="emit('focus-node', n.id)">
              <rect v-if="n.type === 'layer' || n.type === 'implant'" :x="n.x" :y="n.y" :width="n.w" :height="n.h" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1" :fill-opacity="n.type === 'implant' ? 0.45 : 0.92" />
              <polygon v-else-if="n.type === 'trench'" :points="trenchPoints(n)" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <path v-else-if="n.type === 'path'" :d="pathData(n)" :fill="n.closed ? nodeFill(n) : 'none'" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <g v-else-if="n.type === 'dimension'">
                <line :x1="n.x1" :y1="n.y1" :x2="n.x2" :y2="n.y2" stroke="#1e293b" stroke-width="1" />
                <text :x="n.labelX ?? (n.x1 + n.x2) / 2" :y="n.labelY ?? (n.y1 + n.y2) / 2 - 4" font-size="11" fill="#0f172a" text-anchor="middle">{{ n.label }}</text>
              </g>
              <text v-if="n.type === 'layer' && n.label" :x="n.x + 8" :y="n.y + Math.min(n.h - 4, 15)" font-size="10.5" fill="#0f172a" font-weight="600">{{ n.label }}</text>
              <rect
                v-if="diffOutlineColor(n.id) || focusedNodeId === n.id"
                :x="nodeRect(n).x - 2" :y="nodeRect(n).y - 2" :width="nodeRect(n).w + 4" :height="nodeRect(n).h + 4"
                fill="none"
                :stroke="focusedNodeId === n.id ? '#2563eb' : (diffOutlineColor(n.id) ?? '#f59e0b')"
                :stroke-width="focusedNodeId === n.id ? 2.6 : 1.8"
              />
              <text
                v-if="diffBadgeGlyph(n.id)"
                :x="nodeRect(n).x + nodeRect(n).w - 8" :y="nodeRect(n).y + 13"
                font-size="11" font-weight="800" :fill="diffOutlineColor(n.id) ?? '#f59e0b'"
              >{{ diffBadgeGlyph(n.id) }}</text>
            </g>
          </g>
        </svg>
      </div>
    </div>

    <!-- Modes 2, 3, 4: Curtain / Overlay / Original -->
    <div v-else class="cmp-single-wrap">
      <svg class="cmp-svg" :viewBox="`0 0 ${artboardWidth} ${artboardHeight}`">
        <defs>
          <clipPath id="cmpCurtainLeft">
            <rect x="0" y="0" :width="(artboardWidth * curtainPct) / 100" :height="artboardHeight" />
          </clipPath>
          <clipPath id="cmpCurtainRight">
            <rect :x="(artboardWidth * curtainPct) / 100" y="0" :width="artboardWidth" :height="artboardHeight" />
          </clipPath>
        </defs>
        <g :transform="transformStr">
          <rect x="0" y="0" :width="artboardWidth" :height="artboardHeight" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
          <!-- Baseline layer -->
          <g
            v-if="viewMode === 'curtain' || viewMode === 'overlay' || (viewMode === 'original' && originalSide === 'baseline')"
            :clip-path="viewMode === 'curtain' ? 'url(#cmpCurtainLeft)' : undefined"
            :opacity="viewMode === 'overlay' ? 0.38 : 1"
          >
            <g v-for="n in visibleNodes(baselineSnapshot)" :key="'b_' + n.id" class="cmp-node" @click.stop="emit('focus-node', n.id)">
              <rect v-if="n.type === 'layer' || n.type === 'implant'" :x="n.x" :y="n.y" :width="n.w" :height="n.h" :fill="nodeFill(n)" :stroke="viewMode === 'overlay' ? '#64748b' : nodeStroke(n)" stroke-width="1" :stroke-dasharray="viewMode === 'overlay' ? '4 2' : undefined" />
              <polygon v-else-if="n.type === 'trench'" :points="trenchPoints(n)" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <path v-else-if="n.type === 'path'" :d="pathData(n)" :fill="n.closed ? nodeFill(n) : 'none'" :stroke="nodeStroke(n)" stroke-width="1.2" />
            </g>
          </g>
          <!-- Compare layer -->
          <g
            v-if="viewMode === 'curtain' || viewMode === 'overlay' || (viewMode === 'original' && originalSide === 'compare')"
            :clip-path="viewMode === 'curtain' ? 'url(#cmpCurtainRight)' : undefined"
          >
            <g v-for="n in visibleNodes(compareSnapshot)" :key="'c_' + n.id" class="cmp-node" @click.stop="emit('focus-node', n.id)">
              <rect v-if="n.type === 'layer' || n.type === 'implant'" :x="n.x" :y="n.y" :width="n.w" :height="n.h" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1" :fill-opacity="viewMode === 'overlay' ? 0.78 : 0.92" />
              <polygon v-else-if="n.type === 'trench'" :points="trenchPoints(n)" :fill="nodeFill(n)" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <path v-else-if="n.type === 'path'" :d="pathData(n)" :fill="n.closed ? nodeFill(n) : 'none'" :stroke="nodeStroke(n)" stroke-width="1.2" />
              <text v-if="n.type === 'layer' && n.label" :x="n.x + 8" :y="n.y + Math.min(n.h - 4, 15)" font-size="10.5" fill="#0f172a" font-weight="600">{{ n.label }}</text>
              <rect
                v-if="viewMode !== 'original' && (diffOutlineColor(n.id) || focusedNodeId === n.id)"
                :x="nodeRect(n).x - 2" :y="nodeRect(n).y - 2" :width="nodeRect(n).w + 4" :height="nodeRect(n).h + 4"
                fill="none" :stroke="focusedNodeId === n.id ? '#2563eb' : (diffOutlineColor(n.id) ?? '#f59e0b')"
                :stroke-width="focusedNodeId === n.id ? 2.6 : 2"
              />
            </g>
          </g>
        </g>
      </svg>

      <!-- Interactive Curtain Divider Handle -->
      <div
        v-if="viewMode === 'curtain'"
        class="curtain-handle"
        :style="{ left: curtainPct + '%' }"
        @pointerdown="startCurtainDrag"
      >
        <div class="curtain-knob">⇄</div>
      </div>
    </div>

    <!-- Offscreen clean Side-by-Side SVG exclusively for high-res 2x PNG export -->
    <svg ref="exportSvgRef" class="offscreen-export-svg" aria-hidden="true">
      <rect x="0" y="0" :width="artboardWidth * 2 + 36" :height="artboardHeight + 48" fill="#ffffff" />
      <text x="16" y="26" font-size="14" font-weight="700" fill="#1e3a8a">Baseline · {{ baselineLabel }}</text>
      <text :x="artboardWidth + 52" y="26" font-size="14" font-weight="700" fill="#b45309">Compare · {{ compareLabel }}</text>
      <g transform="translate(0 38)">
        <rect x="0" y="0" :width="artboardWidth" :height="artboardHeight" fill="#ffffff" stroke="#cbd5e1" />
        <g v-for="n in visibleNodes(baselineSnapshot)" :key="'eb_' + n.id">
          <rect v-if="n.type === 'layer' || n.type === 'implant'" :x="n.x" :y="n.y" :width="n.w" :height="n.h" :fill="nodeFill(n)" :stroke="nodeStroke(n)" />
          <polygon v-else-if="n.type === 'trench'" :points="trenchPoints(n)" :fill="nodeFill(n)" :stroke="nodeStroke(n)" />
          <path v-else-if="n.type === 'path'" :d="pathData(n)" :fill="n.closed ? nodeFill(n) : 'none'" :stroke="nodeStroke(n)" />
          <text v-if="n.type === 'layer' && n.label" :x="n.x + 8" :y="n.y + Math.min(n.h - 4, 15)" font-size="11" fill="#0f172a" font-weight="600">{{ n.label }}</text>
        </g>
      </g>
      <g :transform="`translate(${artboardWidth + 36} 38)`">
        <rect x="0" y="0" :width="artboardWidth" :height="artboardHeight" fill="#ffffff" stroke="#cbd5e1" />
        <g v-for="n in visibleNodes(compareSnapshot)" :key="'ec_' + n.id">
          <rect v-if="n.type === 'layer' || n.type === 'implant'" :x="n.x" :y="n.y" :width="n.w" :height="n.h" :fill="nodeFill(n)" :stroke="nodeStroke(n)" />
          <polygon v-else-if="n.type === 'trench'" :points="trenchPoints(n)" :fill="nodeFill(n)" :stroke="nodeStroke(n)" />
          <path v-else-if="n.type === 'path'" :d="pathData(n)" :fill="n.closed ? nodeFill(n) : 'none'" :stroke="nodeStroke(n)" />
          <text v-if="n.type === 'layer' && n.label" :x="n.x + 8" :y="n.y + Math.min(n.h - 4, 15)" font-size="11" fill="#0f172a" font-weight="600">{{ n.label }}</text>
          <rect v-if="diffOutlineColor(n.id)" :x="nodeRect(n).x - 2" :y="nodeRect(n).y - 2" :width="nodeRect(n).w + 4" :height="nodeRect(n).h + 4" fill="none" :stroke="diffOutlineColor(n.id) ?? '#f59e0b'" stroke-width="2" />
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.cmp-stage { position: relative; flex: 1; min-height: 0; background: var(--canvas-bg, #e2e8f0); overflow: hidden; user-select: none; cursor: grab; display: flex; }
.cmp-stage:active { cursor: grabbing; }
.cmp-stage-hud { position: absolute; top: 10px; right: 12px; z-index: 15; display: flex; align-items: center; gap: 4px; padding: 4px 6px; border-radius: 7px; background: var(--surface); border: 1px solid var(--line-strong); box-shadow: var(--shadow-sm); font-size: 11px; }
.hud-btn { height: 22px; padding: 0 7px; border-radius: 4px; border: 1px solid var(--line); background: var(--surface-subtle); color: var(--ink); font-size: 11px; font-weight: 600; cursor: pointer; }
.hud-btn.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.hud-zoom { font-family: var(--font-mono); font-size: 11px; color: var(--muted); padding: 0 4px; }
.hud-sep { width: 1px; height: 14px; background: var(--line); margin: 0 2px; }
.cmp-split-grid { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 8px; min-height: 0; }
.cmp-pane { display: flex; flex-direction: column; border: 1px solid var(--line-strong); border-radius: 8px; background: var(--surface); overflow: hidden; min-height: 0; }
.cmp-pane-hdr { display: flex; align-items: center; gap: 6px; padding: 5px 10px; font-size: 11.5px; border-bottom: 1px solid var(--line); background: var(--surface-subtle); }
.pill-dot { width: 8px; height: 8px; border-radius: 50%; }
.pill-dot.base { background: #2563eb; }
.pill-dot.cmp { background: #d97706; }
.pane-lbl { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cmp-single-wrap { position: relative; flex: 1; display: flex; padding: 8px; min-height: 0; }
.cmp-svg { width: 100%; height: 100%; display: block; background: var(--canvas-bg, #f1f5f9); }
.cmp-node { cursor: pointer; }
.curtain-handle { position: absolute; top: 8px; bottom: 8px; width: 2px; background: #2563eb; z-index: 12; cursor: ew-resize; }
.curtain-knob { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 28px; height: 28px; border-radius: 50%; background: #2563eb; color: #fff; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.4); }
.offscreen-export-svg { position: fixed; left: -99999px; top: -99999px; width: 0; height: 0; pointer-events: none; }
</style>
