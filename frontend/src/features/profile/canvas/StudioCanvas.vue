<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { deepClone, getNodeBounds, nextUid } from '../commands/bus'
import type { Artboard, BranchNode, DimensionNode, FreePathNode, ProfileNode } from '../document/types'
import { solveBranchGeometry } from '../geometry/primitives'
import { computeSmartGuides } from '../geometry/smartGuides'
import type { BezierAnchor, Point2D } from '../geometry/types'
import ArtboardBar from '../panels/ArtboardBar.vue'
import { TOOL_META, createNodeFromTool, type StudioStore } from '../state/studioStore'
import AutoDimPreviewOverlay from './AutoDimPreviewOverlay.vue'
import CanvasDefs from './CanvasDefs.vue'
import CanvasNodes from './CanvasNodes.vue'
import CanvasOverlay from './CanvasOverlay.vue'
import CompareArtboards from './CompareArtboards.vue'
import SemOverlay from './SemOverlay.vue'
import ReferenceUnderlay from './ReferenceUnderlay.vue'
import { computeGhostNode } from './renderHelpers'
const props = defineProps<{ store: StudioStore }>()
const viewportEl = ref<HTMLElement>()
const svgEl = ref<SVGSVGElement>()
const spaceDown = ref(false)
const penDraft = ref<BezierAnchor[]>([])
const draftOverride = ref<Record<string, ProfileNode>>({})
type DragSession =
  | { kind: 'pan'; pointerId: number; startX: number; startY: number; origVx: number; origVy: number }
  | { kind: 'move'; pointerId: number; start: Point2D; origNodes: Record<string, ProfileNode> }
  | { kind: 'resize'; pointerId: number; nodeId: string; handle: 'e' | 's' | 'se'; start: Point2D; orig: ProfileNode }
  | { kind: 'branchTip'; pointerId: number; nodeId: string; orig: BranchNode }
  | { kind: 'dimHandle'; pointerId: number; nodeId: string; part: 'dimLabel' | 'dimP1' | 'dimP2'; orig: DimensionNode }
  | { kind: 'bezierAnchor'; pointerId: number; nodeId: string; index: number; part: 'pt' | 'in' | 'out'; orig: FreePathNode }
  | { kind: 'penHandle'; pointerId: number; anchorIndex: number }
  | { kind: 'sem'; pointerId:number }
  | { kind: 'splitDivider'; pointerId: number }
let drag: DragSession | null = null
const isCreateTool = computed(() => Boolean(TOOL_META[props.store.ui.tool].create))
const cursorClass = computed(() =>
  spaceDown.value || props.store.ui.tool === 'pan'
    ? 'cur-grab'
    : isCreateTool.value || props.store.ui.tool === 'eyedropper'
      ? 'cur-crosshair'
      : 'cur-default',
)
const displayNodes = computed<ProfileNode[]>(() =>
  props.store.activeNodes.value.map((n) => draftOverride.value[n.id] ?? n),
)
const ghostNode = computed(() => {
  if (!props.store.ui.pointerInCanvas || !isCreateTool.value || props.store.ui.tool === 'pen' || props.store.ui.tool === 'calibrate') {
    return null
  }
  return computeGhostNode(
    props.store.ui.tool,
    props.store.ui.cursorWorld.x,
    props.store.ui.cursorWorld.y,
    props.store.ui.activeShape,
  )
})
const refImg = computed(() => props.store.activeArtboard.value.referenceImage ?? null)
const splitX = computed(() => Math.round(props.store.activeArtboard.value.width * props.store.ui.splitRatio))
const showRefUnderlay = computed(() => {
  if (!refImg.value || !refImg.value.visible) return false
  if (props.store.ui.traceCompareMode === 'flash') return props.store.ui.flashShowRef
  return true
})
const hideVectorsForFlash = computed(() =>
  Boolean(refImg.value?.visible && props.store.ui.traceCompareMode === 'flash' && props.store.ui.flashShowRef),
)
const compareLayout = computed(() => {
  const gap = 40
  let offsetX = 0
  return props.store.doc.value.artboards.map((ab) => {
    const item = {
      ab,
      offsetX,
      nodes: ab.nodeIds.map((id) => props.store.doc.value.nodes[id]).filter(Boolean),
    }
    offsetX += ab.width + gap
    return item
  })
})
function screenToWorld(clientX: number, clientY: number): Point2D {
  const rect = svgEl.value?.getBoundingClientRect()
  if (!rect) return { x: 0, y: 0 }
  const { x, y, scale } = props.store.ui.view
  return { x: (clientX - rect.left - x) / scale, y: (clientY - rect.top - y) / scale }
}
function zoomFit() {
  const rect = viewportEl.value?.getBoundingClientRect()
  if (!rect || rect.width < 100) return
  const hud = props.store.ui.workspace === 'hud'
  const padL = hud && !props.store.ui.leftCollapsed ? 254 : 36
  const padR = hud && !props.store.ui.rightCollapsed ? 296 : 36
  const availW = Math.max(200, rect.width - padL - padR)
  const availH = Math.max(200, rect.height - 76 - (hud ? 76 : 36))
  let totalW = props.store.activeArtboard.value.width
  let totalH = props.store.activeArtboard.value.height
  if (props.store.ui.compareMode && compareLayout.value.length > 0) {
    const last = compareLayout.value[compareLayout.value.length - 1]
    totalW = last.offsetX + last.ab.width
    totalH = Math.max(...compareLayout.value.map((c) => c.ab.height)) + 34
  }
  const scale = Math.min(availW / totalW, availH / totalH, 1.35)
  props.store.ui.view.scale = Number(scale.toFixed(3))
  props.store.ui.view.x = Math.round(padL + (availW - totalW * scale) / 2)
  props.store.ui.view.y = Math.round(46 + (availH - totalH * scale) / 2)
}
function zoomBy(factor: number, cx?: number, cy?: number) {
  const rect = viewportEl.value?.getBoundingClientRect()
  const mx = cx ?? (rect ? rect.width / 2 : 400)
  const my = cy ?? (rect ? rect.height / 2 : 300)
  const v = props.store.ui.view
  const nextScale = Math.max(0.2, Math.min(4, v.scale * factor))
  const ratio = nextScale / v.scale
  v.x = mx - (mx - v.x) * ratio
  v.y = my - (my - v.y) * ratio
  v.scale = Number(nextScale.toFixed(3))
}
function onWheel(e: WheelEvent) {
  e.preventDefault()
  const rect = svgEl.value?.getBoundingClientRect()
  if (rect) zoomBy(e.deltaY < 0 ? 1.12 : 0.89, e.clientX - rect.left, e.clientY - rect.top)
}
function cancelActiveInteraction() {
  if (drag && svgEl.value?.hasPointerCapture(drag.pointerId)) svgEl.value.releasePointerCapture(drag.pointerId)
  drag = null
  draftOverride.value = {}
  props.store.ui.guides = []
  if (penDraft.value.length) {
    penDraft.value = []
    props.store.showToast('已取消鋼筆繪製並還原')
  }
  if (props.store.ui.tool === 'calibrate') {
    props.store.ui.calibratePoints = []
  }
}
function commitPenPath(closed: boolean) {
  if (penDraft.value.length < 2) { penDraft.value = []; return }
  const node: FreePathNode = {
    id: nextUid('path'), type: 'path', name: closed ? '自由多邊形 / 曲線' : '開放曲線路徑',
    anchors: deepClone(penDraft.value), closed, mat: 'oxide', visible: true, locked: false, roleTag: 'Free Path',
  }
  penDraft.value = []
  props.store.dispatch({ type: 'node.add', node })
  props.store.setTool('select')
  props.store.showToast('已建立自由曲線路徑（可按 A 編輯 Bézier 節點）')
}
function handleEyedropper(nodeId: string | undefined) {
  if (!nodeId) return
  const src = props.store.doc.value.nodes[nodeId]
  if (!src) return
  const mat = 'mat' in src ? src.mat : 'fillMat' in src ? src.fillMat : null
  if (!mat) return
  props.store.ui.sampledMat = mat
  const targets = props.store.ui.selectedIds.filter((id) => id !== nodeId)
  if (targets.length) {
    const cmds = targets
      .map((id) => props.store.doc.value.nodes[id])
      .filter((n): n is ProfileNode => Boolean(n && !n.locked && ('mat' in n || 'fillMat' in n)))
      .map((n) => ({
        type: 'node.update' as const,
        id: n.id,
        patch: ('mat' in n ? { mat } : { fillMat: mat }) as Partial<ProfileNode>,
      }))
    if (cmds.length) {
      props.store.dispatchBatch(cmds)
      props.store.showToast(`已吸取「${src.name}」材料並套用至 ${cmds.length} 個物件`)
      props.store.setTool('select')
      return
    }
  }
  props.store.showToast(`已吸取材料：${mat}（選取目標後再點擊即可套用）`)
}
function startHandleDrag(e: PointerEvent, target: SVGElement, world: Point2D): boolean {
  const handleEl = target.closest<SVGElement>('[data-handle]') ?? target
  const handle = handleEl.dataset.handle
  if (handle === 'splitDivider') {
    svgEl.value?.setPointerCapture(e.pointerId)
    drag = { kind: 'splitDivider', pointerId: e.pointerId }
    return true
  }
  const id = handleEl.dataset.id
  if (!handle || !id) return false
  const orig = props.store.doc.value.nodes[id]
  if (!orig || orig.locked) return true
  svgEl.value?.setPointerCapture(e.pointerId)
  if ((handle === 'dimLabel' || handle === 'dimP1' || handle === 'dimP2') && orig.type === 'dimension') {
    props.store.ui.selectedIds = [id]
    drag = { kind: 'dimHandle', pointerId: e.pointerId, nodeId: id, part: handle, orig: deepClone(orig) }
  } else if (handle === 'branchTip' && orig.type === 'branch') {
    drag = { kind: 'branchTip', pointerId: e.pointerId, nodeId: id, orig: deepClone(orig) }
  } else if ((handle === 'pt' || handle === 'in' || handle === 'out') && orig.type === 'path') {
    drag = { kind: 'bezierAnchor', pointerId: e.pointerId, nodeId: id, index: Number(handleEl.dataset.idx ?? 0), part: handle, orig: deepClone(orig) }
  } else if (handle === 'e' || handle === 's' || handle === 'se') {
    drag = { kind: 'resize', pointerId: e.pointerId, nodeId: id, handle, start: world, orig: deepClone(orig) }
  }
  return true
}
function startMove(e: PointerEvent, nodeId: string) {
  const n = props.store.doc.value.nodes[nodeId]
  if (!n || n.locked) return
  if (!props.store.ui.selectedIds.includes(nodeId)) {
    props.store.ui.selectedIds = e.shiftKey ? [...props.store.ui.selectedIds, nodeId] : [nodeId]
  }
  const origNodes: Record<string, ProfileNode> = {}
  for (const id of props.store.ui.selectedIds) {
    const item = props.store.doc.value.nodes[id]
    if (item && !item.locked) origNodes[id] = deepClone(item)
  }
  svgEl.value?.setPointerCapture(e.pointerId)
  drag = { kind: 'move', pointerId: e.pointerId, start: screenToWorld(e.clientX, e.clientY), origNodes }
}
function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 && e.button !== 1) return
  const world = screenToWorld(e.clientX, e.clientY)
  props.store.ui.cursorWorld = world
  if (e.button === 1 || spaceDown.value || props.store.ui.tool === 'pan') {
    svgEl.value?.setPointerCapture(e.pointerId)
    drag = { kind: 'pan', pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origVx: props.store.ui.view.x, origVy: props.store.ui.view.y }
    return
  }
  if (props.store.ui.compareMode) return
  if (props.store.ui.tool === 'calibrate') {
    if (props.store.ui.calibratePoints.length >= 2) props.store.ui.calibratePoints = []
    props.store.ui.calibratePoints.push(world)
    if (props.store.ui.calibratePoints.length === 1) {
      drag = {kind:'sem',pointerId:e.pointerId}
      svgEl.value?.setPointerCapture(e.pointerId)
    }
    if (props.store.ui.calibratePoints.length === 2) {
      props.store.ui.selectedIds = []
      props.store.showToast('已選兩點，請在底圖面板確認')
    }
    return
  }
  const target = e.target as SVGElement | null
  if (props.store.ui.tool === 'eyedropper') {
    const nodeId = target?.closest<SVGElement>('[data-node-id]')?.dataset.nodeId
    handleEyedropper(nodeId)
    return
  }
  if (props.store.ui.tool === 'pen') {
    penDraft.value.push({ x: Math.round(world.x), y: Math.round(world.y), smooth: true })
    svgEl.value?.setPointerCapture(e.pointerId)
    drag = { kind: 'penHandle', pointerId: e.pointerId, anchorIndex: penDraft.value.length - 1 }
    return
  }
  if (isCreateTool.value) {
    const node = createNodeFromTool(props.store.ui.tool, world.x, world.y, props.store.ui.activeShape)
    if (node) {
      props.store.dispatch({ type: 'node.add', node })
      props.store.setTool('select')
      props.store.showToast(`已放置「${node.name}」`)
    }
    return
  }
  if (target && startHandleDrag(e, target, world)) return
  const nodeId = target?.closest<SVGElement>('[data-node-id]')?.dataset.nodeId
  if (nodeId) startMove(e, nodeId)
  else props.store.ui.selectedIds = []
}
function onCanvasContextMenu(e: MouseEvent) {
  if (props.store.ui.compareMode) return
  const target = e.target as SVGElement | null
  const nodeId = target?.closest<SVGElement>('[data-node-id]')?.dataset.nodeId
  if (!nodeId) return
  if (!props.store.ui.selectedIds.includes(nodeId)) {
    props.store.ui.selectedIds = [nodeId]
  }
  props.store.ui.contextMenu = { open: true, x: e.clientX, y: e.clientY, nodeId }
}
function applyMoveDrag(world: Point2D, session: Extract<DragSession, { kind: 'move' }>) {
  let dx = Math.round(world.x - session.start.x)
  let dy = Math.round(world.y - session.start.y)
  const ids = Object.keys(session.origNodes)
  props.store.ui.guides = []
  if (props.store.ui.snap && ids.length === 1) {
    const b = getNodeBounds(session.origNodes[ids[0]])
    const others = props.store.activeNodes.value.filter((n) => n.visible && !ids.includes(n.id) && n.type !== 'group').map(getNodeBounds)
    const snapped = computeSmartGuides({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }, others, props.store.activeArtboard.value.width, props.store.activeArtboard.value.height)
    dx += snapped.dx; dy += snapped.dy; props.store.ui.guides = snapped.guides
  }
  const next: Record<string, ProfileNode> = {}
  for (const [id, orig] of Object.entries(session.origNodes)) {
    const c = deepClone(orig)
    if (c.type === 'dimension') {
      c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy
      if (c.labelX !== undefined) c.labelX += dx
      if (c.labelY !== undefined) c.labelY += dy
    } else if (c.type === 'breakLine' || c.type === 'sectionLine') {
      c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy
    } else if (c.type === 'insetZoom') {
      c.x += dx; c.y += dy; c.viewX += dx; c.viewY += dy
    } else if (c.type === 'callout') { c.x += dx; c.tx += dx; c.y += dy; c.ty += dy }
    else if (c.type === 'branch') { c.originX += dx; c.originY += dy }
    else if (c.type === 'path') {
      c.anchors = c.anchors.map((a) => ({
        ...a, x: a.x + dx, y: a.y + dy,
        inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : a.inHandle,
        outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : a.outHandle,
      }))
    } else if (c.type !== 'group') { c.x += dx; c.y += dy }
    next[id] = c
  }
  draftOverride.value = next
}
function applyBezierDrag(world: Point2D, s: Extract<DragSession, { kind: 'bezierAnchor' }>) {
  const c = deepClone(s.orig)
  const a = c.anchors[s.index]
  if (!a) return
  if (s.part === 'pt') {
    const dx = Math.round(world.x) - a.x
    const dy = Math.round(world.y) - a.y
    a.x += dx; a.y += dy
    if (a.inHandle) { a.inHandle.x += dx; a.inHandle.y += dy }
    if (a.outHandle) { a.outHandle.x += dx; a.outHandle.y += dy }
  } else if (s.part === 'in') a.inHandle = { x: Math.round(world.x), y: Math.round(world.y) }
  else a.outHandle = { x: Math.round(world.x), y: Math.round(world.y) }
  draftOverride.value = { [c.id]: c }
}
function onPointerMove(e: PointerEvent) {
  const world = screenToWorld(e.clientX, e.clientY)
  props.store.ui.cursorWorld = world
  props.store.ui.pointerInCanvas = true
  if (!drag) return
  if (drag.kind === 'pan') {
    props.store.ui.view.x = drag.origVx + (e.clientX - drag.startX)
    props.store.ui.view.y = drag.origVy + (e.clientY - drag.startY)
  } else if (drag.kind === 'splitDivider') {
    const ratio = Math.max(0.05, Math.min(0.95, world.x / props.store.activeArtboard.value.width))
    props.store.ui.splitRatio = Number(ratio.toFixed(3))
  } else if (drag.kind === 'penHandle') {
    const a = penDraft.value[drag.anchorIndex]
    if (a && Math.hypot(world.x - a.x, world.y - a.y) > 4) {
      a.outHandle = { x: Math.round(world.x), y: Math.round(world.y) }
      a.inHandle = { x: Math.round(2 * a.x - world.x), y: Math.round(2 * a.y - world.y) }
    }
  } else if (drag.kind === 'move') applyMoveDrag(world, drag)
  else if (drag.kind === 'bezierAnchor') applyBezierDrag(world, drag)
  else if (drag.kind === 'resize') {
    const c = deepClone(drag.orig)
    if (c.type === 'layer' || c.type === 'trench' || c.type === 'implant') {
      if (drag.handle === 'e' || drag.handle === 'se') c.w = Math.max(16, Math.round(c.w + (world.x - drag.start.x)))
      if (drag.handle === 's' || drag.handle === 'se') c.h = Math.max(6, Math.round(c.h + (world.y - drag.start.y)))
      draftOverride.value = { [c.id]: c }
    }
  } else if (drag.kind === 'dimHandle') {
    const c = deepClone(drag.orig)
    const wx = Math.round(world.x), wy = Math.round(world.y)
    if (drag.part === 'dimLabel') { c.labelX = wx; c.labelY = wy; c.manualLabelPos = true }
    else if (drag.part === 'dimP1') { c.x1 = wx; c.y1 = wy }
    else { c.x2 = wx; c.y2 = wy }
    draftOverride.value = { [c.id]: c }
  } else if (drag.kind === 'branchTip') {
    const solved = solveBranchGeometry(drag.orig, world)
    if (solved.ok) draftOverride.value = { [drag.nodeId]: { ...drag.orig, angleDeg: solved.data.angleDeg, length: solved.data.length } }
    else props.store.showToast(solved.reason, 'warn')
  }
}
function onPointerUp(e: PointerEvent) {
  if (!drag) return
  if (svgEl.value?.hasPointerCapture(e.pointerId)) svgEl.value.releasePointerCapture(e.pointerId)
  if (drag.kind === 'sem') {
    const p=screenToWorld(e.clientX,e.clientY), a=props.store.ui.calibratePoints[0]
    if (a && Math.hypot(p.x-a.x,p.y-a.y)>3) props.store.ui.calibratePoints.push(p)
  }
  const overrides = Object.values(draftOverride.value)
  drag = null
  draftOverride.value = {}
  props.store.ui.guides = []
  if (overrides.length) {
    props.store.dispatchBatch(overrides.map((n) => ({ type: 'node.update', id: n.id, patch: n })))
  }
}
function onCompareSelect(ab: Artboard, enterEdit = false) {
  props.store.switchArtboard(ab.id)
  if (enterEdit) {
    props.store.ui.compareMode = false
    window.setTimeout(zoomFit, 20)
  }
}
function onKeyDown(e: KeyboardEvent) {
  if (e.code === 'Space') spaceDown.value = true
  if (e.key === 'Escape') { cancelActiveInteraction(); props.store.setTool('select') }
  if (e.key === 'Enter' && props.store.ui.tool === 'pen' && penDraft.value.length >= 2) commitPenPath(penDraft.value.length >= 3)
}
function onKeyUp(e: KeyboardEvent) { if (e.code === 'Space') spaceDown.value = false }
function onDoubleClick() { if (props.store.ui.tool === 'pen' && penDraft.value.length >= 2) commitPenPath(penDraft.value.length >= 3) }
function getSvgElement() { return svgEl.value }
defineExpose({ zoomFit, zoomBy, getSvgElement, cancelActiveInteraction })
onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('resize', zoomFit)
  window.setTimeout(zoomFit, 30)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('resize', zoomFit)
})
</script>
<template>
  <main ref="viewportEl" class="canvas-viewport" :class="cursorClass">
    <ArtboardBar :store="store" @zoom-fit="zoomFit" />
    <div class="stage-wrap">
      <button v-if="store.ui.leftCollapsed" type="button" class="hud-pill hud-left" @click="store.ui.leftCollapsed = false">結構樹</button>
      <button v-if="store.ui.rightCollapsed" type="button" class="hud-pill hud-right" @click="store.ui.rightCollapsed = false">屬性</button>
      <div class="top-hud">
        <span v-if="store.ui.xray" class="hud-badge">薄層透視強化已開啟（按 X 關閉，匯出自動復原）</span>
        <span v-if="refImg && refImg.visible && store.ui.traceCompareMode === 'flash'" class="hud-badge flash-badge">
          閃切比對中（按 \ 鍵切換：{{ store.ui.flashShowRef ? '參考底圖' : '向量重建圖' }}）
        </span>
        <span class="hud-hint" :class="{ activeTool: isCreateTool || store.ui.tool === 'eyedropper' }">
          {{ store.ui.compareMode ? '多畫板並排比較檢視（共享出版風格 · 雙擊任一畫板進入編輯）' : TOOL_META[store.ui.tool].hint }}
        </span>
      </div>
      <svg
        ref="svgEl"
        class="stage-svg"
        xmlns="http://www.w3.org/2000/svg"
        @wheel="onWheel"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="cancelActiveInteraction"
        @pointerleave="store.ui.pointerInCanvas = false"
        @dblclick="onDoubleClick"
        @contextmenu.prevent="onCanvasContextMenu"
      >
        <CanvasDefs />
        <g :transform="`translate(${store.ui.view.x}, ${store.ui.view.y}) scale(${store.ui.view.scale})`">
          <CompareArtboards v-if="store.ui.compareMode" :store="store" :items="compareLayout" @select="onCompareSelect" />
          <!-- Single Artboard Edit View -->
          <template v-else>
            <defs>
              <clipPath id="splitRefClip">
                <rect x="0" y="0" :width="splitX" :height="store.activeArtboard.value.height" />
              </clipPath>
              <clipPath id="splitVecClip">
                <rect :x="splitX" y="0" :width="store.activeArtboard.value.width - splitX" :height="store.activeArtboard.value.height" />
              </clipPath>
            </defs>
            <rect x="0" y="0" :width="store.activeArtboard.value.width" :height="store.activeArtboard.value.height" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" class="artboard-paper" />
            <rect v-if="store.ui.showGrid" x="0" y="0" :width="store.activeArtboard.value.width" :height="store.activeArtboard.value.height" fill="url(#paperGrid)" pointer-events="none" data-export-exclude="true" />
            <ReferenceUnderlay :store="store" :ref-img="refImg" :split-x="splitX" :show-ref-underlay="showRefUnderlay" />
            <text x="18" y="24" fill="#64748b" font-size="11" font-weight="600" pointer-events="none">{{ store.activeArtboard.value.subtitle }}</text>
            <text v-if="store.activeArtboard.value.scaleMode === 'engineering_schematic'" :x="store.activeArtboard.value.width - 16" y="24" text-anchor="end" fill="#b45309" font-size="10.5" font-weight="700" pointer-events="none">非等比例工程示意 (Not to Scale)</text>
            <text v-else-if="store.activeArtboard.value.scaleMode === 'calibrated' && store.activeArtboard.value.calibration" :x="store.activeArtboard.value.width - 16" y="24" text-anchor="end" fill="#0f766e" font-size="10.5" font-weight="700" pointer-events="none">
              Calibrated: {{ store.activeArtboard.value.calibration.pxPerUm.toFixed(1) }} px/μm
            </text>
            <line v-if="store.doc.value.pubStyle === 'cad'" :x1="store.activeArtboard.value.width / 2" y1="34" :x2="store.activeArtboard.value.width / 2" :y2="store.activeArtboard.value.height - 16" stroke="#94a3b8" stroke-width="1" stroke-dasharray="8 4 2 4" pointer-events="none" />
            <g v-if="!hideVectorsForFlash" :clip-path="refImg && refImg.visible && store.ui.traceCompareMode === 'split' ? 'url(#splitVecClip)' : undefined">
              <CanvasNodes :store="store" :nodes="displayNodes" />
            </g>
            <SemOverlay v-if="refImg?.imageId" :store="store" :image="refImg" />
            <AutoDimPreviewOverlay :store="store" />
            <CanvasOverlay :store="store" :nodes="displayNodes" :ghost-node="ghostNode" :pen-draft="penDraft" />
            <slot name="ghost" />
          </template>
        </g>
      </svg>
      <div v-if="store.ui.toast" class="toast" :class="[store.ui.toastTone, { hudToast: store.ui.workspace === 'hud' }]" role="status">{{ store.ui.toast }}</div>
    </div>
  </main>
</template>
<style scoped>
.canvas-viewport { display: flex; flex-direction: column; width: 100%; height: 100%; overflow: hidden; background: var(--bg); }
.stage-wrap { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.cur-crosshair { cursor: crosshair; }
.cur-grab { cursor: grab; }
.cur-default { cursor: default; }
.stage-svg { width: 100%; height: 100%; display: block; touch-action: none; }
.artboard-paper { filter: drop-shadow(0 6px 18px rgba(15, 23, 42, 0.14)); }
.top-hud { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; pointer-events: none; z-index: 15; }
.hud-hint { font-size: 11px; color: var(--ink-secondary); background: var(--surface); border: 1px solid var(--line); padding: 4px 11px; border-radius: 99px; white-space: nowrap; box-shadow: var(--shadow-sm); }
.hud-hint.activeTool { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); font-weight: 600; }
.hud-badge { font-size: 11px; font-weight: 600; color: #ffffff; background: #ea580c; padding: 4px 12px; border-radius: 99px; white-space: nowrap; }
.flash-badge { background: #0f766e; }
.hud-pill { position: absolute; top: 10px; height: 28px; padding: 0 10px; border: 1px solid var(--line-strong); border-radius: 6px; background: var(--surface); color: var(--ink); font-size: 11.5px; font-weight: 600; cursor: pointer; z-index: 22; }
.hud-left { left: 10px; }
.hud-right { right: 10px; }
.toast { position: absolute; bottom: 18px; left: 50%; transform: translateX(-50%); padding: 7px 14px; border-radius: 8px; background: #0f172a; color: #f8fafc; font-size: 12px; font-weight: 500; box-shadow: var(--shadow-lg); z-index: 50; }
.toast.hudToast { bottom: 72px; }
.toast.error { background: #b91c1c; }
.toast.warn { background: #b45309; }
</style>
