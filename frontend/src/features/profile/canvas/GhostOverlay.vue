<script setup lang="ts">
import { computed } from 'vue'
import type { ProfileDocument, ProfileNode } from '../document/types'

import CanvasNodes from './CanvasNodes.vue'
import type { StudioStore } from '../state/studioStore'
const props = defineProps<{
  store: StudioStore
  currentDoc: ProfileDocument
  candidateDoc: ProfileDocument | null
  activeArtboardId: string
  visible: boolean
}>()

interface GhostBox {
  id: string
  name: string
  kind: 'added' | 'modified'
  x: number
  y: number
  w: number
  h: number
}

function boxOf(n: ProfileNode): { x: number; y: number; w: number; h: number } | null {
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

const ghosts = computed<GhostBox[]>(() => {
  if (!props.visible || !props.candidateDoc) return []
  const ab = props.candidateDoc.artboards.find((a) => a.id === props.activeArtboardId) ?? props.candidateDoc.artboards[0]
  if (!ab) return []
  const out: GhostBox[] = []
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
    if (b) out.push({ id: nid, name: cNode.name, kind, ...b })
  }
  return out
})
</script>

<template>
  <g v-if="ghosts.length" data-export-exclude="true" pointer-events="none">
    <g v-if="candidateDoc" opacity=".77">
      <CanvasNodes :store="store" :artboard="candidateDoc.artboards.find(a => a.id === activeArtboardId)"
        :nodes="ghosts.map(g => candidateDoc!.nodes[g.id])" />
    </g>
    <g v-for="g in ghosts" :key="g.id">
      <rect
        :x="g.x"
        :y="g.y"
        :width="g.w"
        :height="g.h"
        rx="4"
        :fill="g.kind === 'added' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(14, 165, 233, 0.16)'"
        :stroke="g.kind === 'added' ? '#059669' : '#0284c7'"
        stroke-width="2"
        stroke-dasharray="6 4"
      />
      <rect
        :x="g.x"
        :y="Math.max(4, g.y - 18)"
        :width="Math.min(180, Math.max(76, g.name.length * 8 + 26))"
        height="16"
        rx="4"
        :fill="g.kind === 'added' ? '#059669' : '#0284c7'"
      />
      <text
        :x="g.x + 6"
        :y="Math.max(15, g.y - 7)"
        fill="#ffffff"
        font-size="10"
        font-weight="600"
      >{{ g.kind === 'added' ? '+ ' : '~ ' }}{{ g.name }}</text>
    </g>
  </g>
</template>
