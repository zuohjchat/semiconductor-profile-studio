<script setup lang="ts">
import { computed } from 'vue'
import { getNodeBounds } from '../commands/operations'
import type { ProfileNode } from '../document/types'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

const props = defineProps<{ timeline: ProcessTimelineState }>()

const activeDeltaView = computed(() => {
  const f = props.timeline.flow.value
  const st = props.timeline.activeResolvedStep.value
  if (!f || !st || f.viewPhase !== 'delta') return null
  return st
})

interface BoxItem {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  beforeBox?: { x: number; y: number; w: number; h: number }
}

function toBox(n: ProfileNode | undefined): BoxItem | null {
  if (!n || n.type === 'group') return null
  const b = getNodeBounds(n)
  if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || b.w <= 0 || b.h <= 0) return null
  return { id: n.id, name: n.name, x: b.x, y: b.y, w: b.w, h: b.h }
}

const addedBoxes = computed<BoxItem[]>(() => {
  const st = activeDeltaView.value
  if (!st) return []
  return st.delta.addedIds.map((id) => toBox(st.after.nodes[id])).filter((x): x is BoxItem => Boolean(x))
})

const modifiedBoxes = computed<BoxItem[]>(() => {
  const st = activeDeltaView.value
  if (!st) return []
  return st.delta.modifiedIds
    .map((id): BoxItem | null => {
      const afterB = toBox(st.after.nodes[id])
      if (!afterB) return null
      const beforeN = st.before.nodes[id]
      const beforeB = beforeN && beforeN.type !== 'group' ? getNodeBounds(beforeN) : undefined
      return { ...afterB, beforeBox: beforeB }
    })
    .filter((x): x is BoxItem => x !== null)
})

const removedBoxes = computed<BoxItem[]>(() => {
  const st = activeDeltaView.value
  if (!st) return []
  return st.delta.removedIds.map((id) => toBox(st.before.nodes[id])).filter((x): x is BoxItem => Boolean(x))
})

const unchangedBoxes = computed<BoxItem[]>(() => {
  const st = activeDeltaView.value
  if (!st) return []
  const changed = new Set([...st.delta.addedIds, ...st.delta.modifiedIds, ...st.delta.removedIds])
  return st.after.nodeIds
    .filter((id) => !changed.has(id))
    .map((id) => toBox(st.after.nodes[id]))
    .filter((x): x is BoxItem => Boolean(x))
})
</script>

<template>
  <g v-if="activeDeltaView" data-export-exclude="true" pointer-events="none">
    <!-- Gently dim unchanged structures so this step's changes stand out immediately -->
    <rect
      v-for="u in unchangedBoxes"
      :key="`u-${u.id}`"
      :x="u.x"
      :y="u.y"
      :width="u.w"
      :height="u.h"
      fill="rgba(248, 250, 252, 0.52)"
      stroke="none"
    />

    <!-- Removed structures (dashed crimson ghost from before-snapshot) -->
    <g v-for="r in removedBoxes" :key="`r-${r.id}`">
      <rect
        :x="r.x"
        :y="r.y"
        :width="r.w"
        :height="r.h"
        fill="rgba(239, 68, 68, 0.14)"
        stroke="#dc2626"
        stroke-width="2"
        stroke-dasharray="6 3"
        rx="2"
      />
      <rect :x="r.x" :y="Math.max(4, r.y - 18)" width="54" height="16" rx="4" fill="#dc2626" />
      <text :x="r.x + 27" :y="Math.max(15, r.y - 7)" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700">
        − 移除
      </text>
    </g>

    <!-- Modified structures (dashed before-outline + amber highlight) -->
    <g v-for="m in modifiedBoxes" :key="`m-${m.id}`">
      <rect
        v-if="m.beforeBox"
        :x="m.beforeBox.x"
        :y="m.beforeBox.y"
        :width="m.beforeBox.w"
        :height="m.beforeBox.h"
        fill="none"
        stroke="#d97706"
        stroke-width="1.3"
        stroke-dasharray="4 3"
        opacity="0.7"
      />
      <rect
        :x="m.x - 1"
        :y="m.y - 1"
        :width="m.w + 2"
        :height="m.h + 2"
        fill="rgba(245, 158, 11, 0.12)"
        stroke="#d97706"
        stroke-width="2.2"
        rx="2"
      />
      <rect :x="m.x" :y="Math.max(4, m.y - 18)" width="54" height="16" rx="4" fill="#d97706" />
      <text :x="m.x + 27" :y="Math.max(15, m.y - 7)" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700">
        ~ 修改
      </text>
    </g>

    <!-- Added structures (emerald highlight) -->
    <g v-for="a in addedBoxes" :key="`a-${a.id}`">
      <rect
        :x="a.x - 1"
        :y="a.y - 1"
        :width="a.w + 2"
        :height="a.h + 2"
        fill="rgba(16, 185, 129, 0.12)"
        stroke="#059669"
        stroke-width="2.2"
        rx="2"
      />
      <rect :x="a.x" :y="Math.max(4, a.y - 18)" width="54" height="16" rx="4" fill="#059669" />
      <text :x="a.x + 27" :y="Math.max(15, a.y - 7)" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700">
        + 新增
      </text>
    </g>
  </g>
</template>
