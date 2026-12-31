<script setup lang="ts">
import { computed } from 'vue'
import type { ProfileNode } from '../document/types'
import { MATERIALS, getMaterialFill, getMaterialTextColor } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'
import {
  collectUsedMaterials,
  computeBranchRender,
  computeFreePathSvg,
  computeTrenchRender,
} from './renderHelpers'

const props = defineProps<{ store: StudioStore; nodes: ProfileNode[] }>()

const usedMaterials = computed(() => collectUsedMaterials(props.nodes))
const strokeW = computed(() => {
  const s = props.store.doc.value.pubStyle
  return s === 'cad' ? 1.35 : s === 'ieee' ? 1.15 : 0.9
})
const borderColor = computed(() => (props.store.doc.value.pubStyle === 'cad' ? '#1e293b' : '#334155'))
</script>

<template>
  <g>
    <g v-for="n in nodes" :key="n.id" :data-node-id="n.id">
      <template v-if="n.visible">
        <g v-if="n.type === 'layer'">
          <rect
            :x="n.x"
            :y="store.ui.xray && n.thin ? n.y - (Math.max(n.h, 14) - n.h) / 2 : n.y"
            :width="n.w"
            :height="store.ui.xray && n.thin ? Math.max(n.h, 14) : n.h"
            :fill="getMaterialFill(n.mat, store.doc.value.pubStyle)"
            :stroke="store.ui.xray && n.thin ? '#ea580c' : borderColor"
            :stroke-width="store.ui.xray && n.thin ? 1.8 : strokeW"
          />
          <text
            v-if="n.label && (n.h >= 14 || (store.ui.xray && n.thin))"
            :x="n.x + n.w / 2"
            :y="(store.ui.xray && n.thin ? n.y - (Math.max(n.h, 14) - n.h) / 2 : n.y) + (store.ui.xray && n.thin ? Math.max(n.h, 14) : n.h) / 2 + 4"
            text-anchor="middle"
            :fill="getMaterialTextColor(n.mat)"
            :font-size="n.h < 22 ? 10 : 12"
            font-weight="600"
            pointer-events="none"
          >{{ n.label }}</text>
        </g>

        <g v-else-if="n.type === 'implant'">
          <rect
            :x="n.x"
            :y="n.y"
            :width="n.w"
            :height="n.h"
            :rx="n.radius"
            :fill="getMaterialFill(n.mat, store.doc.value.pubStyle)"
            :stroke="borderColor"
            :stroke-width="strokeW"
            :stroke-dasharray="store.doc.value.pubStyle === 'cad' ? '4 2' : 'none'"
          />
          <text
            v-if="n.label"
            :x="n.x + n.w / 2"
            :y="n.y + n.h / 2 + 4"
            text-anchor="middle"
            fill="#ffffff"
            font-size="10.5"
            font-weight="600"
            pointer-events="none"
          >{{ n.label }}</text>
        </g>

        <g v-else-if="n.type === 'trench'">
          <template v-for="tr in [computeTrenchRender(n, store.ui.xray)]" :key="n.id">
            <path :d="tr.outerPath" fill="#ffffff" :stroke="borderColor" :stroke-width="strokeW" />
            <path
              v-if="tr.filmPath"
              :d="tr.filmPath"
              :fill="getMaterialFill(n.oxideMat, store.doc.value.pubStyle)"
              :stroke="store.ui.xray ? '#ea580c' : borderColor"
              :stroke-width="store.ui.xray ? 1.8 : strokeW"
            />
            <template v-if="n.splitPoly && tr.lowerFillPath && tr.sepRect && tr.upperRect">
              <path :d="tr.lowerFillPath" :fill="getMaterialFill(n.lowerFillMat, store.doc.value.pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
              <rect :x="tr.sepRect.x" :y="tr.sepRect.y" :width="tr.sepRect.w" :height="tr.sepRect.h" :fill="getMaterialFill(n.oxideMat, store.doc.value.pubStyle)" :stroke="borderColor" :stroke-width="strokeW * 0.8" />
              <rect :x="tr.upperRect.x" :y="tr.upperRect.y" :width="tr.upperRect.w" :height="tr.upperRect.h" rx="2" :fill="getMaterialFill(n.fillMat, store.doc.value.pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
              <text v-if="tr.innerBox.w >= 40" :x="tr.upperRect.x + tr.upperRect.w / 2" :y="tr.upperRect.y + tr.upperRect.h / 2 + 4" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" pointer-events="none">Gate</text>
              <text v-if="tr.innerBox.w >= 40" :x="tr.innerBox.x + tr.innerBox.w / 2" :y="tr.sepRect.y + tr.sepRect.h + 26" text-anchor="middle" fill="#fff" font-size="10" font-weight="700" pointer-events="none">P⁺ / FP</text>
            </template>
            <template v-else-if="tr.fillPath">
              <path :d="tr.fillPath" :fill="getMaterialFill(n.fillMat, store.doc.value.pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
              <text v-if="tr.innerBox.w >= 34 && tr.innerBox.h >= 28" :x="tr.innerBox.x + tr.innerBox.w / 2" :y="tr.innerBox.y + tr.innerBox.h / 2 + 4" text-anchor="middle" :fill="getMaterialTextColor(n.fillMat)" font-size="10.5" font-weight="700" pointer-events="none">
                {{ MATERIALS[n.fillMat]?.short || 'Fill' }}
              </text>
            </template>
          </template>
        </g>

        <g v-else-if="n.type === 'branch'">
          <path :d="computeBranchRender(n).path" :fill="getMaterialFill(n.fillMat, store.doc.value.pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
        </g>

        <g v-else-if="n.type === 'path'">
          <path
            :d="computeFreePathSvg(n)"
            :fill="n.closed && !n.strokeOnly ? getMaterialFill(n.mat, store.doc.value.pubStyle) : 'none'"
            :stroke="borderColor"
            :stroke-width="strokeW + 0.3"
          />
        </g>

        <g v-else-if="n.type === 'arrowGroup'">
          <line
            v-for="idx in Math.max(1, n.count)"
            :key="idx"
            :x1="n.count > 1 ? n.x + ((idx - 1) * n.w) / (n.count - 1) : n.x + n.w / 2"
            :y1="n.y + 14"
            :x2="n.count > 1 ? n.x + ((idx - 1) * n.w) / (n.count - 1) : n.x + n.w / 2"
            :y2="n.y + n.h"
            stroke="#1f2937"
            stroke-width="1.8"
            marker-end="url(#arrowHead)"
          />
          <text v-if="n.label" :x="n.x + n.w / 2" :y="n.y + 8" text-anchor="middle" fill="#1f2937" font-size="10.5" font-weight="700">{{ n.label }}</text>
          <rect :x="n.x - 8" :y="n.y - 6" :width="n.w + 16" :height="n.h + 12" fill="transparent" />
        </g>

        <g v-else-if="n.type === 'callout'">
          <circle :cx="n.x" :cy="n.y" r="3.5" fill="#ea580c" />
          <polyline :points="`${n.x},${n.y} ${n.tx - 12},${n.ty} ${n.tx},${n.ty}`" fill="none" stroke="#334155" stroke-width="1.2" />
          <rect :x="n.tx" :y="n.ty - 11" :width="Math.max(82, n.text.length * 6.8 + 14)" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
          <text :x="n.tx + 7" :y="n.ty + 4" fill="#0f172a" font-size="11" font-weight="600">{{ n.text }}</text>
        </g>

        <g v-else-if="n.type === 'dimension'">
          <line :x1="n.x1" :y1="n.y1" :x2="n.x2" :y2="n.y2" stroke="#334155" stroke-width="1.2" marker-start="url(#dimArrow)" marker-end="url(#dimArrow)" />
          <rect :x="(n.x1 + n.x2) / 2 - Math.max(76, n.label.length * 6.6 + 14) / 2" :y="(n.y1 + n.y2) / 2 - 10" :width="Math.max(76, n.label.length * 6.6 + 14)" height="19" rx="3" fill="#ffffff" />
          <text :x="(n.x1 + n.x2) / 2" :y="(n.y1 + n.y2) / 2 + 3.5" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="600">{{ n.label }}</text>
        </g>
      </template>
    </g>

    <!-- Auto Material Legend -->
    <g v-if="store.ui.showLegend && usedMaterials.length" pointer-events="none">
      <rect
        :x="store.activeArtboard.value.width - 118"
        :y="store.activeArtboard.value.height - (22 + usedMaterials.length * 18) - 14"
        width="104"
        :height="22 + usedMaterials.length * 18"
        rx="5"
        fill="rgba(255,255,255,0.94)"
        stroke="#cbd5e1"
        stroke-width="1"
      />
      <text
        :x="store.activeArtboard.value.width - 110"
        :y="store.activeArtboard.value.height - (22 + usedMaterials.length * 18)"
        fill="#475569"
        font-size="9.5"
        font-weight="700"
      >MATERIALS</text>
      <g v-for="(mk, idx) in usedMaterials" :key="mk">
        <rect
          :x="store.activeArtboard.value.width - 110"
          :y="store.activeArtboard.value.height - (22 + usedMaterials.length * 18) + 8 + idx * 18"
          width="12"
          height="10"
          rx="2"
          :fill="getMaterialFill(mk, store.doc.value.pubStyle)"
          stroke="#475569"
          stroke-width="0.7"
        />
        <text
          :x="store.activeArtboard.value.width - 93"
          :y="store.activeArtboard.value.height - (22 + usedMaterials.length * 18) + 16.5 + idx * 18"
          fill="#1e293b"
          font-size="10"
          font-weight="500"
        >{{ MATERIALS[mk]?.short || mk }}</text>
      </g>
    </g>
  </g>
</template>
