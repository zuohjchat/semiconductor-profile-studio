<script setup lang="ts">
import { computed } from 'vue'
import type { ReferenceImage } from '../document/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{
  store: StudioStore
  refImg: ReferenceImage | null
  splitX: number
  showRefUnderlay: boolean
}>()

const ab = computed(() => props.store.activeArtboard.value)
</script>

<template>
  <g v-if="showRefUnderlay && refImg" data-export-exclude="true" :clip-path="store.ui.traceCompareMode === 'split' ? 'url(#splitRefClip)' : undefined" pointer-events="none">
    <image
      :href="refImg.dataUrl"
      :x="refImg.x"
      :y="refImg.y"
      :width="refImg.w"
      :height="refImg.h"
      :opacity="store.ui.traceCompareMode === 'overlay' ? refImg.opacity : 1"
      :transform="refImg.rotation ? `rotate(${refImg.rotation} ${refImg.x + refImg.w / 2} ${refImg.y + refImg.h / 2})` : undefined"
      preserveAspectRatio="xMidYMid meet"
    />
  </g>
  <g v-if="refImg && refImg.visible && store.ui.traceCompareMode === 'split'" data-export-exclude="true">
    <line :x1="splitX" y1="0" :x2="splitX" :y2="ab.height" stroke="#ea580c" stroke-width="2" />
    <circle :cx="splitX" :cy="ab.height / 2" r="11" fill="#ea580c" stroke="#ffffff" stroke-width="2" data-handle="splitDivider" style="cursor:ew-resize" />
    <text :x="splitX" :y="ab.height / 2 + 3.5" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="700" pointer-events="none">⇄</text>
  </g>
</template>
