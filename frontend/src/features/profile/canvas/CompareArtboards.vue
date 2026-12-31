<script setup lang="ts">
import type { Artboard, ProfileNode } from '../document/types'
import type { StudioStore } from '../state/studioStore'
import CanvasNodes from './CanvasNodes.vue'

defineProps<{
  store: StudioStore
  items: { ab: Artboard; offsetX: number; nodes: ProfileNode[] }[]
}>()

const emit = defineEmits<{
  (e: 'select', ab: Artboard, enterEdit: boolean): void
}>()
</script>

<template>
  <g
    v-for="item in items"
    :key="item.ab.id"
    :transform="`translate(${item.offsetX}, 24)`"
    @click="emit('select', item.ab, false)"
    @dblclick.stop="emit('select', item.ab, true)"
  >
    <text x="6" y="-8" fill="#475569" font-size="13" font-weight="700">{{ item.ab.name }}</text>
    <rect
      x="0"
      y="0"
      :width="item.ab.width"
      :height="item.ab.height"
      rx="4"
      fill="#ffffff"
      :stroke="item.ab.id === store.activeArtboard.value.id ? '#3b4ec7' : '#cbd5e1'"
      :stroke-width="item.ab.id === store.activeArtboard.value.id ? 2.5 : 1"
      class="artboard-paper"
    />
    <text x="18" y="24" fill="#64748b" font-size="11" font-weight="600" pointer-events="none">{{ item.ab.subtitle }}</text>
    <CanvasNodes :store="store" :nodes="item.nodes" :artboard="item.ab" />
  </g>
</template>
