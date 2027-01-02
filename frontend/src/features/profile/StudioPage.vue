<script setup lang="ts">
import { loadReference } from './state/sem'
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { protect } from '../../shared/workspace'
import * as apiW2 from './apiWave2'
import GhostOverlay from './canvas/GhostOverlay.vue'
import StepDeltaOverlay from './canvas/StepDeltaOverlay.vue'
import StudioCanvas from './canvas/StudioCanvas.vue'
import { downloadTextFile } from './canvas/renderHelpers'
import AutoDimPanel from './panels/AutoDimPanel.vue'
import CommandPalette from './panels/CommandPalette.vue'
import ComparisonWorkspace from './panels/ComparisonWorkspace.vue'
import ContextMenu from './panels/ContextMenu.vue'
import GhostCandidateBar from './panels/GhostCandidateBar.vue'
import InspectorPanel from './panels/InspectorPanel.vue'
import LibraryDrawer from './panels/LibraryDrawer.vue'
import ProcessTimelineDock from './panels/ProcessTimelineDock.vue'
import PublishPreviewModal from './panels/PublishPreviewModal.vue'
import RevisionModal from './panels/RevisionModal.vue'
import SaveProjectModal from './panels/SaveProjectModal.vue'
import StatusBar from './panels/StatusBar.vue'
import StructureTree from './panels/StructureTree.vue'
import ToolRail from './panels/ToolRail.vue'
import TopbarWorkbench from './panels/TopbarWorkbench.vue'
import WorkspaceHubModal from './panels/WorkspaceHubModal.vue'
import { createStudioStore, type StudioTool } from './state/studioStore'
import { createCloudWorkspace } from './state/useCloudWorkspace'
import { createProcessTimelineState } from './state/useProcessTimeline'

defineProps<{ title: string }>()

const store = createStudioStore()
const timeline = createProcessTimelineState(store)
const canvasRef = ref<InstanceType<typeof StudioCanvas>>()
const ghostBarRef = ref<InstanceType<typeof GhostCandidateBar>>()
const cloud = createCloudWorkspace(store, () => buildThumbnailSvg())
const activeCandidate = ref<apiW2.CandidateDetail | null>(null)
const showGhostPreview = ref(true)
const focusedGhostNodeId = ref<string | null>(null)
const publishOpen = ref(false)
const comparisonOpen = ref(false)

watch(
  () => cloud.state.drawingId,
  async (drwId, _, onCleanup) => {
    activeCandidate.value = null
    if (!drwId) return
    let current = true
    onCleanup(() => { current = false })
    try {
      const list = await apiW2.listCandidates(drwId)
      const pending = list.find((c) => c.status === 'pending')
      if (!current || !pending || cloud.state.drawingId !== drwId) return
      const candidate = await apiW2.getCandidate(drwId, pending.id)
      if (current && cloud.state.drawingId === drwId && candidate.drawingId === drwId &&
          candidate.status === 'pending' && !activeCandidate.value) {
        activeCandidate.value = candidate
        showGhostPreview.value = true
      }
    } catch { /* non-blocking background candidate check */ }
  },
)

// 機敏圖面紅線：僅接上 workspace.ts protect() 未存保護，嚴禁使用 shared/recovery.ts
protect(() => store.isDirty.value)

function buildCleanSvgMarkup(transparent = false, composite = false): { svg: string; width: number; height: number } | null {
  const src = canvasRef.value?.getSvgElement()
  if (!src) return null
  const clone = src.cloneNode(true) as SVGSVGElement
  clone.querySelectorAll('[data-export-exclude="true"]').forEach((el) => el.remove())

  // Remove any split clip-path on vector layer so full vector drawing exports cleanly
  clone.querySelectorAll('[clip-path="url(#splitVecClip)"]').forEach((el) => el.removeAttribute('clip-path'))
  if (transparent) {
    clone.querySelectorAll('.artboard-paper').forEach((el) => {
      el.setAttribute('fill', 'none')
      el.setAttribute('stroke', 'none')
    })
  }

  let width = store.activeArtboard.value.width
  let height = store.activeArtboard.value.height
  if (composite) {
    const gap = 40
    width = store.doc.value.artboards.reduce((acc, a, i) => acc + a.width + (i > 0 ? gap : 0), 0)
    height = Math.max(...store.doc.value.artboards.map((a) => a.height)) + 34
  }

  clone.setAttribute('viewBox', `0 0 ${width} ${height}`)
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  const vp = clone.querySelector('g[transform]')
  if (vp) vp.removeAttribute('transform')
  return { svg: new XMLSerializer().serializeToString(clone), width, height }
}

function buildThumbnailSvg(): string {
  const res = buildCleanSvgMarkup(false, false)
  if (!res) return ''
  return res.svg.replace(/width="[^"]*"\s*height="[^"]*"/, 'width="100%" height="100%"')
}

async function withCleanExportState(composite: boolean, fn: () => void) {
  const prevXray = store.ui.xray
  const prevFlash = store.ui.flashShowRef
  const prevCompare = store.ui.compareMode
  store.ui.xray = false
  store.ui.flashShowRef = false
  if (composite) store.ui.compareMode = true
  await nextTick()
  window.requestAnimationFrame(() => {
    try {
      fn()
    } finally {
      store.ui.xray = prevXray
      store.ui.flashShowRef = prevFlash
      store.ui.compareMode = prevCompare
    }
  })
}

function renderSvgToPng(svg: string, width: number, height: number, scale: number, transparent: boolean, filename: string, toastMsg: string) {
  const img = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  img.onload = () => {
    const cvs = document.createElement('canvas')
    cvs.width = Math.round(width * scale)
    cvs.height = Math.round(height * scale)
    const ctx = cvs.getContext('2d')
    if (ctx) {
      ctx.scale(scale, scale)
      if (!transparent) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
      }
      ctx.drawImage(img, 0, 0)
      const a = document.createElement('a')
      a.href = cvs.toDataURL('image/png')
      a.download = filename
      a.click()
      store.showToast(toastMsg)
    }
    URL.revokeObjectURL(url)
  }
  img.src = url
}

function onExportSvg() {
  void withCleanExportState(false, () => {
    const res = buildCleanSvgMarkup(false, false)
    if (!res) return
    downloadTextFile(`${store.doc.value.name}.svg`, res.svg, 'image/svg+xml;charset=utf-8')
    store.showToast('已匯出純淨出版級 SVG（已自動剝離底圖與 UI 疊層）')
  })
}

function onExportPng(scale: number, transparent: boolean) {
  void withCleanExportState(false, () => {
    const res = buildCleanSvgMarkup(transparent, false)
    if (!res) return
    const suffix = transparent ? `transparent_${scale}x` : `${scale}x`
    renderSvgToPng(
      res.svg,
      res.width,
      res.height,
      scale,
      transparent,
      `${store.doc.value.name}_${suffix}.png`,
      transparent ? `已匯出透明背景 PNG (${scale}×)` : `已匯出白底高解析 PNG (${scale}×)`,
    )
  })
}

function onExportComposite() {
  void withCleanExportState(true, () => {
    const res = buildCleanSvgMarkup(false, true)
    if (!res) return
    renderSvgToPng(
      res.svg,
      res.width,
      res.height,
      2,
      false,
      `${store.doc.value.name}_compare_2x.png`,
      `已匯出多畫板並排比較組圖（共 ${store.doc.value.artboards.length} 張，2× PNG）`,
    )
  })
}

function onExportSprofile() {
  const text = store.exportSprofileText()
  downloadTextFile(`${store.doc.value.name}.sprofile`, text, 'application/json;charset=utf-8')
  store.showToast('已另存可攜專案檔 (.sprofile)')
}

async function onExportPptx() {
  try {
    const { blob, meta } = await apiW2.exportPptxBlob(store.doc.value)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${store.doc.value.name}.pptx`
    a.click()
    URL.revokeObjectURL(url)
    store.showToast(`已匯出原生可編輯 PowerPoint (${meta.slideCount} 頁 · ${meta.shapeCount} DrawingML 圖形)`)
  } catch (err) {
    store.showToast(err instanceof Error ? err.message : 'PPTX 匯出失敗', 'error')
  }
}

function onImportFile(file: File) {
  if (store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要匯入新檔並取代目前畫布？')) return
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string' && store.importJsonText(reader.result)) {
      cloud.clearBinding()
      canvasRef.value?.zoomFit()
    }
  }
  reader.readAsText(file)
}

function onGlobalPaste(e: ClipboardEvent) {
  if (isTypingTarget(e.target)) return
  const items = e.clipboardData?.items
  if (!items) return
  for (const item of Array.from(items)) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (!file) continue
      loadReference(store,file)
      e.preventDefault()
      break
    }
  }
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onGlobalKeyDown(e: KeyboardEvent) {
  const k = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && k === 's') {
    e.preventDefault()
    if (e.shiftKey) void cloud.openRevisions(true)
    else void cloud.saveWorking()
    return
  }
  if ((e.ctrlKey || e.metaKey) && k === 'k') {
    e.preventDefault()
    store.ui.commandPaletteOpen = !store.ui.commandPaletteOpen
    return
  }
  if (isTypingTarget(e.target)) return

  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault()
    if (e.shiftKey) store.redo()
    else store.undo()
    return
  }
  if ((e.ctrlKey || e.metaKey) && k === 'y') {
    e.preventDefault()
    store.redo()
    return
  }
  if ((e.ctrlKey || e.metaKey) && k === 'd' && store.ui.selectedIds.length) {
    e.preventDefault()
    store.dispatch({ type: 'node.duplicate', ids: [...store.ui.selectedIds] })
    return
  }
  if (e.shiftKey && k === 'a') {
    e.preventDefault()
    store.ui.libraryOpen = !store.ui.libraryOpen
    return
  }
  if (e.key === '\\') {
    if (store.activeArtboard.value.referenceImage?.visible) {
      e.preventDefault()
      store.ui.traceCompareMode = 'flash'
      store.ui.flashShowRef = !store.ui.flashShowRef
      store.showToast(store.ui.flashShowRef ? '閃切檢視：參考底圖' : '閃切檢視：向量重建圖')
    }
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (store.ui.selectedIds.length) {
      e.preventDefault()
      store.dispatch({ type: 'node.delete', ids: [...store.ui.selectedIds] })
    }
    return
  }
  if (e.key === 'Escape') {
    if (comparisonOpen.value) {
      comparisonOpen.value = false
      return
    }
    store.ui.libraryOpen = false
    store.ui.commandPaletteOpen = false
    store.ui.contextMenu.open = false
    store.closeAutoDimPreview()
    store.setTool('select')
    return
  }
  if (k === '0') { canvasRef.value?.zoomFit(); return }
  if (k === 'x') { store.ui.xray = !store.ui.xray; return }

  const map: Record<string, StudioTool> = {
    v: 'select', a: 'node', h: 'pan', u: 'shape', i: 'eyedropper',
    t: 'trench', b: 'branch', l: 'layer', d: 'implant', p: 'pen', r: 'arrow', m: 'callout',
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && map[k]) {
    store.setTool(map[k])
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeyDown)
  window.addEventListener('paste', onGlobalPaste)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeyDown)
  window.removeEventListener('paste', onGlobalPaste)
})
</script>

<template>
  <div class="studio-shell">
    <TopbarWorkbench
      :store="store"
      :cloud="cloud"
      @export-svg="onExportSvg"
      @export-png-transparent="onExportPng(2, true)"
      @export-png-2x="onExportPng(2, false)"
      @export-png-3x="onExportPng(3, false)"
      @export-composite="onExportComposite"
      @export-pptx="onExportPptx"
      @export-sprofile="onExportSprofile"
      @open-publish="publishOpen = true"
      @open-compare="comparisonOpen = !comparisonOpen"
      @open-json-candidate="ghostBarRef?.openJsonModal()"
      @import-file="onImportFile"
      @zoom-fit="canvasRef?.zoomFit()"
    />

    <div
      class="workbench"
      :class="{
        hud: store.ui.workspace === 'hud',
        leftClosed: store.ui.leftCollapsed,
        rightClosed: store.ui.rightCollapsed,
      }"
    >
      <ToolRail :store="store" />
      <StructureTree :store="store" />
      <LibraryDrawer :store="store" />
      <StudioCanvas ref="canvasRef" :store="store">
        <template #ghost>
          <StepDeltaOverlay :timeline="timeline" />
          <GhostOverlay :store="store"
            :current-doc="store.doc.value"
            :candidate-doc="activeCandidate?.document ?? null"
            :active-artboard-id="store.activeArtboard.value.id"
            :visible="showGhostPreview"
            :focused-node-id="focusedGhostNodeId"
          />
        </template>
      </StudioCanvas>
      <GhostCandidateBar
        ref="ghostBarRef"
        :store="store"
        :cloud="cloud"
        :candidate="activeCandidate"
        :show-ghost="showGhostPreview"
        @update:show-ghost="showGhostPreview = $event"
        @loaded="activeCandidate = $event; if (!$event) focusedGhostNodeId = null"
        @focus-node="focusedGhostNodeId = $event"
      />
      <AutoDimPanel :store="store" />
      <InspectorPanel :store="store" :timeline="timeline" />
      <ComparisonWorkspace :open="comparisonOpen" :store="store" :timeline="timeline" @close="comparisonOpen = false" />
    </div>

    <ProcessTimelineDock :store="store" :timeline="timeline" @clear-cloud="cloud.clearBinding()" />

    <StatusBar
      :store="store"
      :timeline="timeline"
      @zoom-in="canvasRef?.zoomBy(1.15)"
      @zoom-out="canvasRef?.zoomBy(0.87)"
      @zoom-fit="canvasRef?.zoomFit()"
      @clear-cloud="cloud.clearBinding()"
    />

    <ContextMenu :store="store" />
    <CommandPalette
      @studio-ai="ghostBarRef?.openAi()"
      :store="store"
      @export-svg="onExportSvg"
      @export-png="onExportPng(2, false)"
      @zoom-fit="canvasRef?.zoomFit()"
    />
    <WorkspaceHubModal
      :store="store"
      :cloud="cloud"
      :get-thumbnail="buildThumbnailSvg"
      @zoom-fit="canvasRef?.zoomFit()"
      @open-publish="publishOpen = true"
    />
    <PublishPreviewModal
      :open="publishOpen"
      :store="store"
      :cloud="cloud"
      :get-thumbnail="buildThumbnailSvg"
      @close="publishOpen = false"
    />
    <RevisionModal :cloud="cloud" @zoom-fit="canvasRef?.zoomFit()" />
    <SaveProjectModal :store="store" :cloud="cloud" @export-sprofile="onExportSprofile" />
  </div>
</template>

<style scoped>
.studio-shell {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto 26px;
  height: 100%;
  width: 100%;
  min-width: 0;
  max-width: 100vw;
  overflow: hidden;
  user-select: none;
}
.workbench {
  position: relative;
  display: grid;
  grid-template-columns: 44px 230px minmax(0, 1fr) 272px;
  min-height: 0;
  overflow: hidden;
}
.workbench.leftClosed {
  grid-template-columns: 44px minmax(0, 1fr) 272px;
}
.workbench.rightClosed {
  grid-template-columns: 44px 230px minmax(0, 1fr);
}
.workbench.leftClosed.rightClosed {
  grid-template-columns: 44px minmax(0, 1fr);
}
.workbench.hud {
  display: block;
}
</style>
