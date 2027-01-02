<script setup lang="ts">
import { computed } from 'vue'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()

const preview = computed(() => {
  if (!props.store.ui.autoDimOpen) return null
  const p = props.store.ui.autoDimPreview
  if (!p || p.artboardId !== props.store.activeArtboard.value.id) return null
  return p
})

const selectedSet = computed(() => new Set(props.store.ui.autoDimSelectedKeys))
</script>

<template>
  <g v-if="preview" data-export-exclude="true" pointer-events="none">
    <g v-for="c in preview.candidates" :key="c.autoKey">
      <template v-if="c.state === 'existing'">
        <line
          :x1="c.x1" :y1="c.y1" :x2="c.x2" :y2="c.y2"
          stroke="#10b981" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.5"
        />
      </template>
      <template v-else-if="c.state === 'ambiguous'">
        <line
          :x1="c.x1" :y1="c.y1" :x2="c.x2" :y2="c.y2"
          stroke="#d97706" stroke-width="1.6" stroke-dasharray="4 3"
          :opacity="selectedSet.has(c.autoKey) ? 0.95 : 0.4"
        />
        <rect
          :x="c.labelX - 58" :y="c.labelY - 9" width="116" height="18" rx="3"
          fill="#fef3c7" stroke="#d97706" stroke-width="1"
          :opacity="selectedSet.has(c.autoKey) ? 0.95 : 0.55"
        />
        <text :x="c.labelX" :y="c.labelY + 3" text-anchor="middle" fill="#92400e" font-size="9.5" font-weight="600">
          ⚠ {{ c.displayName }}
        </text>
      </template>
      <template v-else>
        <line
          :x1="c.x1" :y1="c.y1" :x2="c.x2" :y2="c.y2"
          :stroke="selectedSet.has(c.autoKey) ? '#2563eb' : '#94a3b8'"
          :stroke-width="selectedSet.has(c.autoKey) ? 1.8 : 1.1"
          stroke-dasharray="5 3"
          :opacity="selectedSet.has(c.autoKey) ? 0.95 : 0.4"
        />
        <circle :cx="c.x1" :cy="c.y1" r="2.8" :fill="selectedSet.has(c.autoKey) ? '#2563eb' : '#94a3b8'" />
        <circle :cx="c.x2" :cy="c.y2" r="2.8" :fill="selectedSet.has(c.autoKey) ? '#2563eb' : '#94a3b8'" />
        <g :opacity="selectedSet.has(c.autoKey) ? 0.96 : 0.45">
          <rect
            :x="c.labelX - Math.max(54, c.previewLabel.length * 3.4 + 10)"
            :y="c.labelY - 9.5"
            :width="Math.max(108, c.previewLabel.length * 6.8 + 20)"
            height="19" rx="3.5"
            :fill="c.status === 'missing_spec' ? '#fffbeb' : '#eff6ff'"
            :stroke="selectedSet.has(c.autoKey) ? (c.status === 'missing_spec' ? '#d97706' : '#2563eb') : '#cbd5e1'"
            stroke-width="1"
          />
          <text
            :x="c.labelX" :y="c.labelY + 3.5" text-anchor="middle"
            :fill="c.status === 'missing_spec' ? '#92400e' : '#1d4ed8'"
            font-size="10" font-weight="600"
          >{{ c.previewLabel }}</text>
        </g>
      </template>
    </g>
  </g>
</template>
