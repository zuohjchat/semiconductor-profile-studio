<script setup lang="ts">
import { getNodeBounds } from '../commands/bus'
import type { ProfileNode } from '../document/types'
import { bezierAnchorsToSvgPath } from '../geometry/primitives'
import type { BezierAnchor } from '../geometry/types'
import type { StudioStore } from '../state/studioStore'
import { computeBranchRender, computeFreePathSvg, computeTrenchRender } from './renderHelpers'

defineProps<{
  store: StudioStore
  nodes: ProfileNode[]
  ghostNode: ProfileNode | null
  penDraft: BezierAnchor[]
}>()
</script>

<template>
  <g data-export-exclude="true">
    <line
      v-for="(g, i) in store.ui.guides"
      :key="i"
      :x1="g.x1"
      :y1="g.y1"
      :x2="g.x2"
      :y2="g.y2"
      stroke="#e11d48"
      :stroke-width="1.2 / store.ui.view.scale"
      stroke-dasharray="4 3"
      pointer-events="none"
    />

    <g v-if="ghostNode" opacity="0.45" pointer-events="none">
      <rect
        v-if="ghostNode.type === 'layer' || ghostNode.type === 'implant' || ghostNode.type === 'arrowGroup'"
        :x="ghostNode.x"
        :y="ghostNode.y"
        :width="ghostNode.w"
        :height="ghostNode.h"
        rx="4"
        fill="#3b4ec7"
        stroke="#1d4ed8"
        stroke-dasharray="4 3"
      />
      <path
        v-else-if="ghostNode.type === 'trench'"
        :d="computeTrenchRender(ghostNode, false).outerPath"
        fill="#3b4ec7"
        stroke="#1d4ed8"
        stroke-dasharray="4 3"
      />
      <path
        v-else-if="ghostNode.type === 'branch'"
        :d="computeBranchRender(ghostNode).path"
        fill="#3b4ec7"
        stroke="#1d4ed8"
        stroke-dasharray="4 3"
      />
      <path
        v-else-if="ghostNode.type === 'path'"
        :d="computeFreePathSvg(ghostNode)"
        :fill="ghostNode.closed && !ghostNode.strokeOnly ? '#3b4ec7' : 'none'"
        stroke="#1d4ed8"
        stroke-width="2"
        stroke-dasharray="4 3"
      />
      <circle v-else-if="ghostNode.type === 'callout'" :cx="ghostNode.x" :cy="ghostNode.y" r="5" fill="#ea580c" />
    </g>

    <!-- 2-Point Scale Calibration Overlay -->
    <g v-if="store.ui.calibratePoints.length" pointer-events="none">
      <line
        v-if="store.ui.calibratePoints.length === 2"
        :x1="store.ui.calibratePoints[0].x"
        :y1="store.ui.calibratePoints[0].y"
        :x2="store.ui.calibratePoints[1].x"
        :y2="store.ui.calibratePoints[1].y"
        stroke="#ea580c"
        stroke-width="2"
        stroke-dasharray="5 3"
      />
      <circle
        v-for="(cp, idx) in store.ui.calibratePoints"
        :key="`cal_${idx}`"
        :cx="cp.x"
        :cy="cp.y"
        r="5"
        fill="#ffffff"
        stroke="#ea580c"
        stroke-width="2"
      />
    </g>

    <g v-if="penDraft.length" pointer-events="none">
      <path :d="bezierAnchorsToSvgPath(penDraft, false)" fill="none" stroke="#3b4ec7" stroke-width="1.8" stroke-dasharray="4 3" />
      <circle v-for="(pt, idx) in penDraft" :key="idx" :cx="pt.x" :cy="pt.y" r="4" fill="#ffffff" stroke="#ea580c" stroke-width="1.6" />
    </g>

    <g v-for="id in store.ui.selectedIds" :key="id">
      <template v-for="n in [nodes.find((x) => x.id === id)]" :key="id">
        <template v-if="n && n.visible && n.type !== 'group'">
          <rect
            :x="getNodeBounds(n).x - 1.5"
            :y="getNodeBounds(n).y - 1.5"
            :width="getNodeBounds(n).w + 3"
            :height="getNodeBounds(n).h + 3"
            fill="none"
            stroke="#3b4ec7"
            :stroke-width="1.6 / store.ui.view.scale"
            :stroke-dasharray="n.locked ? '3 3' : 'none'"
            pointer-events="none"
          />
          <template v-if="store.ui.selectedIds.length === 1 && !n.locked && (n.type === 'layer' || n.type === 'trench' || n.type === 'implant')">
            <rect :x="n.x + n.w - 4" :y="n.y + n.h / 2 - 4" width="8" height="8" rx="1.5" fill="#fff" stroke="#ea580c" stroke-width="1.8" data-handle="e" :data-id="n.id" style="cursor:ew-resize" />
            <rect :x="n.x + n.w / 2 - 4" :y="n.y + n.h - 4" width="8" height="8" rx="1.5" fill="#fff" stroke="#ea580c" stroke-width="1.8" data-handle="s" :data-id="n.id" style="cursor:ns-resize" />
            <rect :x="n.x + n.w - 4" :y="n.y + n.h - 4" width="8" height="8" rx="1.5" fill="#fff" stroke="#ea580c" stroke-width="1.8" data-handle="se" :data-id="n.id" style="cursor:nwse-resize" />
          </template>
          <template v-if="store.ui.selectedIds.length === 1 && !n.locked && n.type === 'branch'">
            <circle :cx="computeBranchRender(n).tipX" :cy="computeBranchRender(n).tipY" r="5.5" fill="#ffffff" stroke="#ea580c" stroke-width="2" data-handle="branchTip" :data-id="n.id" style="cursor:move" />
          </template>
          <template v-if="store.ui.selectedIds.length === 1 && !n.locked && n.type === 'dimension'">
            <circle :cx="n.x1" :cy="n.y1" r="5" fill="#ffffff" stroke="#ea580c" stroke-width="2" data-handle="dimP1" :data-id="n.id" style="cursor:move" />
            <circle :cx="n.x2" :cy="n.y2" r="5" fill="#ffffff" stroke="#ea580c" stroke-width="2" data-handle="dimP2" :data-id="n.id" style="cursor:move" />
          </template>
          <template v-if="store.ui.selectedIds.length === 1 && !n.locked && n.type === 'path'">
            <g v-for="(a, idx) in n.anchors" :key="idx">
              <line v-if="a.inHandle" :x1="a.x" :y1="a.y" :x2="a.inHandle.x" :y2="a.inHandle.y" stroke="#64748b" stroke-width="1" />
              <line v-if="a.outHandle" :x1="a.x" :y1="a.y" :x2="a.outHandle.x" :y2="a.outHandle.y" stroke="#64748b" stroke-width="1" />
              <circle v-if="a.inHandle" :cx="a.inHandle.x" :cy="a.inHandle.y" r="3.8" fill="#3b4ec7" stroke="#fff" stroke-width="1" data-handle="in" :data-id="n.id" :data-idx="idx" style="cursor:grab" />
              <circle v-if="a.outHandle" :cx="a.outHandle.x" :cy="a.outHandle.y" r="3.8" fill="#3b4ec7" stroke="#fff" stroke-width="1" data-handle="out" :data-id="n.id" :data-idx="idx" style="cursor:grab" />
              <rect :x="a.x - 4" :y="a.y - 4" width="8" height="8" rx="1.5" fill="#fff" stroke="#ea580c" stroke-width="1.8" data-handle="pt" :data-id="n.id" :data-idx="idx" style="cursor:move" />
            </g>
          </template>
        </template>
      </template>
    </g>
  </g>
</template>
