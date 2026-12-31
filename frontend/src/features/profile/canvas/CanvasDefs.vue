<script setup lang="ts">
import { MATERIAL_LIST } from '../materials/catalog'

const hatchMaterials = MATERIAL_LIST.filter((m) => m.hatch !== 'none')
</script>

<template>
  <defs>
    <marker id="arrowHead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#1f2937" />
    </marker>
    <marker id="dimArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M 0 2 L 9 5 L 0 8 z" fill="#334155" />
    </marker>
    <pattern id="paperGrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e5e7eb" stroke-width="0.7" />
    </pattern>

    <!-- IEEE Color Hatch Patterns -->
    <pattern
      v-for="m in hatchMaterials"
      :id="`pat_${m.id}`"
      :key="m.id"
      width="8"
      height="8"
      patternUnits="userSpaceOnUse"
    >
      <rect width="8" height="8" :fill="m.ieee" />
      <path v-if="m.hatch === 'cross'" d="M0 0L8 8M8 0L0 8" :stroke="m.stroke" stroke-width="0.7" opacity="0.45" />
      <path v-else-if="m.hatch === 'diagL'" d="M0 8L8 0" :stroke="m.stroke" stroke-width="0.75" opacity="0.38" />
      <path v-else-if="m.hatch === 'diagR'" d="M0 0L8 8" :stroke="m.stroke" stroke-width="0.8" opacity="0.42" />
      <path v-else-if="m.hatch === 'fine'" d="M0 4L8 4" :stroke="m.stroke" stroke-width="0.6" opacity="0.35" />
      <path v-else-if="m.hatch === 'metal'" d="M0 8L8 0" :stroke="m.stroke" stroke-width="0.85" opacity="0.32" />
      <path v-else-if="m.hatch === 'horiz'" d="M0 3H8M0 7H8" :stroke="m.stroke" stroke-width="0.6" opacity="0.3" />
      <g v-else-if="m.hatch === 'dots'">
        <circle cx="2" cy="2" r="0.8" :fill="m.stroke" opacity="0.45" />
        <circle cx="6" cy="6" r="0.8" :fill="m.stroke" opacity="0.45" />
      </g>
    </pattern>

    <!-- Monochrome Print Hatch Patterns -->
    <pattern
      v-for="m in hatchMaterials"
      :id="`pat_mono_${m.id}`"
      :key="`mono_${m.id}`"
      width="8"
      height="8"
      patternUnits="userSpaceOnUse"
    >
      <rect width="8" height="8" :fill="m.mono" />
      <path v-if="m.hatch === 'cross'" d="M0 0L8 8M8 0L0 8" stroke="#111827" stroke-width="0.75" opacity="0.55" />
      <path v-else-if="m.hatch === 'diagL'" d="M0 8L8 0" stroke="#111827" stroke-width="0.75" opacity="0.48" />
      <path v-else-if="m.hatch === 'diagR'" d="M0 0L8 8" stroke="#111827" stroke-width="0.85" opacity="0.55" />
      <path v-else-if="m.hatch === 'fine'" d="M0 4L8 4" stroke="#111827" stroke-width="0.65" opacity="0.45" />
      <path v-else-if="m.hatch === 'metal'" d="M0 8L8 0" stroke="#111827" stroke-width="0.9" opacity="0.42" />
      <path v-else-if="m.hatch === 'horiz'" d="M0 3H8M0 7H8" stroke="#111827" stroke-width="0.65" opacity="0.42" />
      <g v-else-if="m.hatch === 'dots'">
        <circle cx="2" cy="2" r="0.9" fill="#111827" opacity="0.55" />
        <circle cx="6" cy="6" r="0.9" fill="#111827" opacity="0.55" />
      </g>
    </pattern>
  </defs>
</template>
