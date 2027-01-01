<script setup lang="ts">
import { computed } from 'vue'
import { getNodeBounds } from '../commands/bus'
import type { ProfileDocument, ProfileNode } from '../document/types'
import type { StudioStore } from '../state/studioStore'
import CanvasNodes from './CanvasNodes.vue'

const props = defineProps<{
  store: StudioStore
  currentDoc: ProfileDocument
  candidateDoc: ProfileDocument | null
  activeArtboardId: string
  visible: boolean
  focusedNodeId?: string | null
}>()

interface GhostItem {
  id: string
  name: string
  kind: 'added' | 'modified' | 'removed'
  x: number
  y: number
  w: number
  h: number
  origBox?: { x: number; y: number; w: number; h: number }
  deltaLabel?: string
}

function boxOf(n: ProfileNode): { x: number; y: number; w: number; h: number } | null {
  const b = getNodeBounds(n)
  if (b && Number.isFinite(b.x) && Number.isFinite(b.y) && b.w > 0 && b.h > 0) {
    return b
  }
  if ('x' in n && 'y' in n && 'w' in n && 'h' in n) {
    return { x: n.x, y: n.y, w: n.w, h: n.h }
  }
  if (n.type === 'branch') {
    return { x: n.originX - 24, y: n.originY - 12, w: Math.max(n.length, 40), h: Math.max(n.entryW, 24) }
  }
  if (n.type === 'dimension') {
    return { x: Math.min(n.x1, n.x2), y: Math.min(n.y1, n.y2) - 10, w: Math.max(Math.abs(n.x2 - n.x1), 40), h: 20 }
  }
  if (n.type === 'callout') {
    return { x: n.tx - 36, y: n.ty - 12, w: 72, h: 24 }
  }
  return null
}

function summarizeNodeDelta(orig: ProfileNode, next: ProfileNode): string {
  const tags: string[] = []
  if ('h' in orig && 'h' in next && orig.h !== next.h) tags.push(`H ${Math.round(orig.h)}→${Math.round(next.h)}`)
  if ('w' in orig && 'w' in next && orig.w !== next.w) tags.push(`W ${Math.round(orig.w)}→${Math.round(next.w)}`)
  if ('radius' in orig && 'radius' in next && orig.radius !== next.radius) tags.push(`R ${orig.radius}→${next.radius}`)
  if ('oxideThick' in orig && 'oxideThick' in next && orig.oxideThick !== next.oxideThick) tags.push(`Tox ${orig.oxideThick}→${next.oxideThick}`)
  if ('x' in orig && 'x' in next && orig.x !== next.x) tags.push(`ΔX ${next.x - orig.x > 0 ? '+' : ''}${Math.round(next.x - orig.x)}`)
  if ('y' in orig && 'y' in next && orig.y !== next.y) tags.push(`ΔY ${next.y - orig.y > 0 ? '+' : ''}${Math.round(next.y - orig.y)}`)
  if ('mat' in orig && 'mat' in next && orig.mat !== next.mat) tags.push(`${next.mat}`)
  if ('fillMat' in orig && 'fillMat' in next && orig.fillMat !== next.fillMat) tags.push(`填充 ${next.fillMat}`)
  if ('oxideMat' in orig && 'oxideMat' in next && orig.oxideMat !== next.oxideMat) tags.push(`膜 ${next.oxideMat}`)
  if ('text' in orig && 'text' in next && orig.text !== next.text) tags.push('文字')
  if ('label' in orig && 'label' in next && orig.label !== next.label) tags.push('標註')
  return tags.slice(0, 2).join(' · ')
}

const candidateArtboard = computed(() => {
  if (!props.candidateDoc) return undefined
  return props.candidateDoc.artboards.find((a) => a.id === props.activeArtboardId) ?? props.candidateDoc.artboards[0]
})

const currentArtboard = computed(() => {
  return props.currentDoc.artboards.find((a) => a.id === props.activeArtboardId) ?? props.currentDoc.artboards[0]
})

const styleDiffLabel = computed(() => {
  if (!props.visible || !candidateArtboard.value || !currentArtboard.value) return ''
  const prev = currentArtboard.value.styleOverrides ?? {}
  const next = candidateArtboard.value.styleOverrides ?? {}
  const diffs: string[] = []
  if (prev.fontSize !== next.fontSize && next.fontSize !== undefined) diffs.push(`字級 → ${next.fontSize}px`)
  if (prev.strokeWidth !== next.strokeWidth && next.strokeWidth !== undefined) diffs.push(`線寬 → ${next.strokeWidth}px`)
  if (prev.showLegend !== next.showLegend && next.showLegend !== undefined) diffs.push(next.showLegend ? '顯示圖例' : '隱藏圖例')
  return diffs.join(' · ')
})

const ghosts = computed<GhostItem[]>(() => {
  if (!props.visible || !props.candidateDoc || !candidateArtboard.value) return []
  const ab = candidateArtboard.value
  const curAb = currentArtboard.value
  const out: GhostItem[] = []
  const candSet = new Set(ab.nodeIds)

  for (const nid of ab.nodeIds) {
    const cNode = props.candidateDoc.nodes[nid]
    if (!cNode || cNode.visible === false) continue
    const orig = props.currentDoc.nodes[nid]
    const kind: 'added' | 'modified' | null = !orig
      ? 'added'
      : JSON.stringify(orig) !== JSON.stringify(cNode)
        ? 'modified'
        : null
    if (!kind) continue
    const b = boxOf(cNode)
    if (b) {
      out.push({
        id: nid,
        name: cNode.name,
        kind,
        ...b,
        origBox: orig ? (boxOf(orig) ?? undefined) : undefined,
        deltaLabel: orig ? summarizeNodeDelta(orig, cNode) : '新增',
      })
    }
  }

  if (curAb) {
    for (const nid of curAb.nodeIds) {
      if (candSet.has(nid)) continue
      const orig = props.currentDoc.nodes[nid]
      if (!orig || orig.visible === false) continue
      const b = boxOf(orig)
      if (b) out.push({ id: nid, name: orig.name, kind: 'removed', ...b, deltaLabel: '移除' })
    }
  }
  return out
})

const renderCandidateNodes = computed<ProfileNode[]>(() => {
  if (!props.candidateDoc) return []
  return ghosts.value
    .filter((g) => g.kind !== 'removed')
    .map((g) => props.candidateDoc!.nodes[g.id])
    .filter((n): n is ProfileNode => Boolean(n))
})

const renderOriginalNodes = computed<ProfileNode[]>(() => {
  return ghosts.value
    .filter((g) => g.kind === 'modified' || g.kind === 'removed')
    .map((g) => props.currentDoc.nodes[g.id])
    .filter((n): n is ProfileNode => Boolean(n))
})

function strokeFor(kind: GhostItem['kind'], focused: boolean): string {
  if (focused) return '#f59e0b'
  if (kind === 'added') return '#059669'
  if (kind === 'removed') return '#e11d48'
  return '#0284c7'
}

function fillFor(kind: GhostItem['kind'], focused: boolean): string {
  if (focused) return 'rgba(245, 158, 11, 0.14)'
  if (kind === 'added') return 'rgba(16, 185, 129, 0.10)'
  if (kind === 'removed') return 'rgba(225, 29, 72, 0.10)'
  return 'rgba(14, 165, 233, 0.08)'
}

function symbolFor(kind: GhostItem['kind']): string {
  return kind === 'added' ? '+' : kind === 'removed' ? '−' : '~'
}
</script>

<template>
  <g v-if="ghosts.length || styleDiffLabel" data-export-exclude="true" pointer-events="none">
    <!-- Subtle veil over original modified/removed silhouettes -->
    <g v-if="renderOriginalNodes.length" opacity="0.26">
      <CanvasNodes :store="store" :artboard="currentArtboard" :nodes="renderOriginalNodes" hide-legend />
    </g>

    <!-- Original dashed bounds for modified/removed nodes so RD sees exact shift/growth -->
    <g v-for="g in ghosts" :key="'orig-' + g.id">
      <rect
        v-if="g.origBox"
        :x="g.origBox.x - 1"
        :y="g.origBox.y - 1"
        :width="g.origBox.w + 2"
        :height="g.origBox.h + 2"
        rx="3"
        fill="none"
        stroke="#64748b"
        stroke-width="1.25"
        stroke-dasharray="4 3"
        opacity="0.78"
      />
    </g>

    <!-- Real geometry rendering of candidate nodes (true corners, oxide thickness, materials, labels) -->
    <g v-if="renderCandidateNodes.length" opacity="0.92">
      <CanvasNodes :store="store" :artboard="candidateArtboard" :nodes="renderCandidateNodes" hide-legend />
    </g>

    <!-- Semantic diff outlines, focus halos, and concise pills -->
    <g v-for="g in ghosts" :key="g.id">
      <rect
        v-if="focusedNodeId === g.id"
        :x="g.x - 5"
        :y="g.y - 5"
        :width="g.w + 10"
        :height="g.h + 10"
        rx="6"
        fill="none"
        stroke="#f59e0b"
        stroke-width="2.5"
        opacity="0.85"
      />
      <rect
        :x="g.x - 1.5"
        :y="g.y - 1.5"
        :width="g.w + 3"
        :height="g.h + 3"
        rx="3.5"
        :fill="fillFor(g.kind, focusedNodeId === g.id)"
        :stroke="strokeFor(g.kind, focusedNodeId === g.id)"
        :stroke-width="focusedNodeId === g.id ? 2.2 : 1.6"
        :stroke-dasharray="g.kind === 'removed' ? '4 3' : g.kind === 'added' ? 'none' : '6 3'"
      />
      <g :transform="`translate(${Math.max(4, g.x)}, ${Math.max(6, g.y - 20)})`">
        <rect
          x="0"
          y="0"
          :width="Math.min(220, Math.max(84, (g.name.length + (g.deltaLabel?.length ?? 0)) * 7.2 + 28))"
          height="17"
          rx="4"
          :fill="strokeFor(g.kind, focusedNodeId === g.id)"
          opacity="0.94"
        />
        <text
          x="6"
          y="12"
          fill="#ffffff"
          font-size="10"
          font-weight="600"
          font-family="var(--font-sans)"
        >
          {{ symbolFor(g.kind) }} {{ g.name.slice(0, 14) }}{{ g.deltaLabel ? ' · ' + g.deltaLabel : '' }}
        </text>
      </g>
    </g>

    <!-- Artboard publication presentation diff banner -->
    <g v-if="styleDiffLabel && candidateArtboard" :transform="`translate(${Math.max(16, candidateArtboard.width / 2 - 110)}, 8)`">
      <rect x="0" y="0" width="220" height="22" rx="11" fill="#0284c7" opacity="0.92" />
      <text x="110" y="14.5" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600">
        ◈ 出版呈現預覽：{{ styleDiffLabel }}
      </text>
    </g>
  </g>
</template>
