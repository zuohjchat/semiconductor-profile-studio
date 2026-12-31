<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { protect } from '../../shared/workspace'
import StudioCanvas from './canvas/StudioCanvas.vue'
import { downloadTextFile } from './canvas/renderHelpers'
import InspectorPanel from './panels/InspectorPanel.vue'
import LibraryDrawer from './panels/LibraryDrawer.vue'
import StatusBar from './panels/StatusBar.vue'
import StructureTree from './panels/StructureTree.vue'
import ToolRail from './panels/ToolRail.vue'
import TopbarWorkbench from './panels/TopbarWorkbench.vue'
import { createStudioStore, type StudioTool } from './state/studioStore'

defineProps<{ title: string }>()

const store = createStudioStore()
const canvasRef = ref<InstanceType<typeof StudioCanvas>>()

// 機敏圖面紅線：僅接上 workspace.ts protect() 未存保護，嚴禁使用 shared/recovery.ts
protect(() => store.isDirty.value)

function buildCleanSvgMarkup(): string | null {
  const src = canvasRef.value?.getSvgElement()
  if (!src) return null
  const ab = store.activeArtboard.value
  const clone = src.cloneNode(true) as SVGSVGElement
  clone.setAttribute('viewBox', `0 0 ${ab.width} ${ab.height}`)
  clone.setAttribute('width', String(ab.width))
  clone.setAttribute('height', String(ab.height))
  clone.querySelectorAll('[data-export-exclude="true"]').forEach((el) => el.remove())
  const vp = clone.querySelector('g[transform]')
  if (vp) vp.removeAttribute('transform')
  return new XMLSerializer().serializeToString(clone)
}

function onExportSvg() {
  const prevXray = store.ui.xray
  store.ui.xray = false
  window.requestAnimationFrame(() => {
    const svgText = buildCleanSvgMarkup()
    store.ui.xray = prevXray
    if (!svgText) return
    downloadTextFile(`${store.doc.value.name}.svg`, svgText, 'image/svg+xml;charset=utf-8')
    store.showToast('已匯出純淨出版級 SVG')
  })
}

function onExportPng() {
  const prevXray = store.ui.xray
  store.ui.xray = false
  window.requestAnimationFrame(() => {
    const svgText = buildCleanSvgMarkup()
    store.ui.xray = prevXray
    if (!svgText) return
    const ab = store.activeArtboard.value
    const img = new Image()
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }))
    img.onload = () => {
      const cvs = document.createElement('canvas')
      cvs.width = ab.width * 2
      cvs.height = ab.height * 2
      const ctx = cvs.getContext('2d')
      if (ctx) {
        ctx.scale(2, 2)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, ab.width, ab.height)
        ctx.drawImage(img, 0, 0)
        const a = document.createElement('a')
        a.href = cvs.toDataURL('image/png')
        a.download = `${store.doc.value.name}_2x.png`
        a.click()
        store.showToast('已匯出高解析 PNG (2×)')
      }
      URL.revokeObjectURL(url)
    }
    img.src = url
  })
}

function onExportSprofile() {
  const text = store.exportSprofileText()
  downloadTextFile(`${store.doc.value.name}.sprofile`, text, 'application/json;charset=utf-8')
  store.showToast('已另存可攜專案檔 (.sprofile)')
}

function onImportFile(file: File) {
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string' && store.importJsonText(reader.result)) {
      canvasRef.value?.zoomFit()
    }
  }
  reader.readAsText(file)
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onGlobalKeyDown(e: KeyboardEvent) {
  if (isTypingTarget(e.target)) return
  const k = e.key.toLowerCase()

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
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (store.ui.selectedIds.length) {
      e.preventDefault()
      store.dispatch({ type: 'node.delete', ids: [...store.ui.selectedIds] })
    }
    return
  }
  if (e.key === 'Escape') {
    store.ui.libraryOpen = false
    store.setTool('select')
    return
  }
  if (k === '0') { canvasRef.value?.zoomFit(); return }
  if (k === 'x') { store.ui.xray = !store.ui.xray; return }

  const map: Record<string, StudioTool> = {
    v: 'select', a: 'node', h: 'pan', t: 'trench', b: 'branch',
    l: 'layer', d: 'implant', p: 'pen', r: 'arrow', m: 'callout',
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && map[k]) {
    store.setTool(map[k])
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKeyDown))
onUnmounted(() => window.removeEventListener('keydown', onGlobalKeyDown))
</script>

<template>
  <div class="studio-shell">
    <TopbarWorkbench
      :store="store"
      @export-svg="onExportSvg"
      @export-png="onExportPng"
      @export-sprofile="onExportSprofile"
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
      <StudioCanvas ref="canvasRef" :store="store" />
      <InspectorPanel :store="store" />
    </div>

    <StatusBar
      :store="store"
      @zoom-in="canvasRef?.zoomBy(1.15)"
      @zoom-out="canvasRef?.zoomBy(0.87)"
      @zoom-fit="canvasRef?.zoomFit()"
    />
  </div>
</template>

<style scoped>
.studio-shell {
  display: grid;
  grid-template-rows: minmax(0, 1fr) 26px;
  height: 100%;
  width: 100%;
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
