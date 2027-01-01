<script setup lang="ts">
import { computed } from 'vue'
import type { StudioStore } from '../state/studioStore'
import type { ReferenceImage } from '../document/types'
import { transform } from '../document/sem'

const props = defineProps<{ store: StudioStore; image: ReferenceImage }>()
const ui = props.store.ui
const board = computed(() => transform(props.image).board)
</script>

<template>
  <g data-export-exclude="true" stroke-linecap="round" pointer-events="none">
    <polyline
      v-if="ui.sem.preview && ui.sem.path.length"
      :points="ui.sem.path.map(board).map(p => `${p.x},${p.y}`).join(' ')"
      fill="none"
      stroke="#f59e0b"
      stroke-width="2"
    />
    <line
      v-if="ui.calibratePoints.length === 1"
      :x1="ui.calibratePoints[0].x"
      :y1="ui.calibratePoints[0].y"
      :x2="ui.cursorWorld.x"
      :y2="ui.cursorWorld.y"
      stroke="#ef4444"
      stroke-dasharray="4 2"
    />
  </g>
</template>
