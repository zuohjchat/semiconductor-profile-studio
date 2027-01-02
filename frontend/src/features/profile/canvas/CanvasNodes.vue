<script setup lang="ts">
import { computed } from 'vue'
import { getDimensionGroup, isDimensionVisible } from '../annotations/specDimensions'
import type { Artboard, DimensionNode, ProfileNode } from '../document/types'
import { MATERIALS, getMaterialFill, getMaterialTextColor } from '../materials/catalog'
import type { StudioStore } from '../state/studioStore'
import {
  buildBreakLinePath,
  collectUsedMaterials,
  computeBranchRender,
  computeFreePathSvg,
  computeTrenchRender,
} from './renderHelpers'

const props = defineProps<{
  store: StudioStore
  nodes: ProfileNode[]
  artboard?: Artboard
  hideLegend?: boolean
}>()

const targetAb = computed(() => props.artboard ?? props.store.activeArtboard.value)
const pubStyle = computed(() => props.store.doc.value.pubStyle)
const usedMaterials = computed(() => collectUsedMaterials(props.nodes))
const strokeW = computed(() => {
  if (targetAb.value.styleOverrides?.strokeWidth !== undefined) return targetAb.value.styleOverrides.strokeWidth
  const s = pubStyle.value
  return s === 'cad' ? 1.35 : s === 'monochrome' ? 1.25 : s === 'ieee' ? 1.15 : 0.9
})
const borderColor = computed(() => {
  const s = pubStyle.value
  return s === 'monochrome' ? '#111827' : s === 'cad' ? '#1e293b' : '#334155'
})

/** Structural nodes eligible to be mirrored inside an Inset Zoom lens */
const structuralNodes = computed(() =>
  props.nodes.filter((n) => n.visible && n.type !== 'insetZoom' && n.type !== 'group'),
)

function dimColor(n: DimensionNode): string {
  if (pubStyle.value === 'monochrome') return '#111827'
  if (n.status === 'detached') return '#dc2626'
  if (n.status === 'missing_spec') return '#d97706'
  const grp = getDimensionGroup(props.store.doc.value, n.dimGroupId)
  return grp?.color || borderColor.value
}

function dimMetrics(n: DimensionNode) {
  const mx = (n.x1 + n.x2) / 2
  const my = (n.y1 + n.y2) / 2
  const lx = n.labelX ?? mx
  const ly = n.labelY ?? my
  const dx = n.x2 - n.x1
  const dy = n.y2 - n.y1
  const len = Math.hypot(dx, dy) || 1
  const nx = (-dy / len) * 5
  const ny = (dx / len) * 5
  const pillW = Math.max(76, n.label.length * 6.6 + 16)
  const hasLeader = Math.hypot(lx - mx, ly - my) > 14
  return { mx, my, lx, ly, nx, ny, pillW, hasLeader }
}
</script>

<template>
  <g>
    <g v-for="n in nodes" :key="n.id" :data-node-id="n.id">
      <template v-if="isDimensionVisible(store.doc.value, n)">
        <g v-if="n.type === 'layer'">
          <rect
            :x="n.x"
            :y="store.ui.xray && n.thin ? n.y - (Math.max(n.h, 14) - n.h) / 2 : n.y"
            :width="n.w"
            :height="store.ui.xray && n.thin ? Math.max(n.h, 14) : n.h"
            :fill="getMaterialFill(n.mat, pubStyle)"
            :stroke="store.ui.xray && n.thin ? '#ea580c' : borderColor"
            :stroke-width="store.ui.xray && n.thin ? 1.8 : strokeW"
          />
          <text
            v-if="n.label && (n.h >= 14 || (store.ui.xray && n.thin))"
            :x="n.x + n.w / 2"
            :y="(store.ui.xray && n.thin ? n.y - (Math.max(n.h, 14) - n.h) / 2 : n.y) + (store.ui.xray && n.thin ? Math.max(n.h, 14) : n.h) / 2 + 4"
            text-anchor="middle"
            :fill="getMaterialTextColor(n.mat, pubStyle)"
            :font-size="targetAb.styleOverrides?.fontSize ?? (n.h < 22 ? 10 : 12)"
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
            :fill="getMaterialFill(n.mat, pubStyle)"
            :stroke="borderColor"
            :stroke-width="strokeW"
            :stroke-dasharray="pubStyle === 'cad' || pubStyle === 'monochrome' ? '4 2' : 'none'"
          />
          <text
            v-if="n.label"
            :x="n.x + n.w / 2"
            :y="n.y + n.h / 2 + 4"
            text-anchor="middle"
            :fill="pubStyle === 'monochrome' ? '#111827' : '#ffffff'"
            :font-size="targetAb.styleOverrides?.fontSize ?? 10.5"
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
              :fill="getMaterialFill(n.oxideMat, pubStyle)"
              :stroke="store.ui.xray ? '#ea580c' : borderColor"
              :stroke-width="store.ui.xray ? 1.8 : strokeW"
            />
            <template v-if="n.splitPoly && tr.lowerFillPath && tr.sepRect && tr.upperRect">
              <path :d="tr.lowerFillPath" :fill="getMaterialFill(n.lowerFillMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
              <rect :x="tr.sepRect.x" :y="tr.sepRect.y" :width="tr.sepRect.w" :height="tr.sepRect.h" :fill="getMaterialFill(n.oxideMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW * 0.8" />
              <rect :x="tr.upperRect.x" :y="tr.upperRect.y" :width="tr.upperRect.w" :height="tr.upperRect.h" rx="2" :fill="getMaterialFill(n.fillMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
              <text v-if="tr.innerBox.w >= 40" :x="tr.upperRect.x + tr.upperRect.w / 2" :y="tr.upperRect.y + tr.upperRect.h / 2 + 4" text-anchor="middle" :fill="pubStyle === 'monochrome' ? '#111827' : '#fff'" :font-size="targetAb.styleOverrides?.fontSize ?? 10.5" font-weight="700" pointer-events="none">Gate</text>
              <text v-if="tr.innerBox.w >= 40" :x="tr.innerBox.x + tr.innerBox.w / 2" :y="tr.sepRect.y + tr.sepRect.h + 26" text-anchor="middle" :fill="pubStyle === 'monochrome' ? '#111827' : '#fff'" :font-size="targetAb.styleOverrides?.fontSize ?? 10" font-weight="700" pointer-events="none">P⁺ / FP</text>
            </template>
            <template v-else-if="tr.fillPath">
              <path :d="tr.fillPath" :fill="getMaterialFill(n.fillMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
              <text v-if="tr.innerBox.w >= 34 && tr.innerBox.h >= 28" :x="tr.innerBox.x + tr.innerBox.w / 2" :y="tr.innerBox.y + tr.innerBox.h / 2 + 4" text-anchor="middle" :fill="getMaterialTextColor(n.fillMat, pubStyle)" :font-size="targetAb.styleOverrides?.fontSize ?? 10.5" font-weight="700" pointer-events="none">
                {{ MATERIALS[n.fillMat]?.short || 'Fill' }}
              </text>
            </template>
          </template>
        </g>

        <g v-else-if="n.type === 'branch'">
          <path :d="computeBranchRender(n).path" :fill="getMaterialFill(n.fillMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW" />
        </g>

        <g v-else-if="n.type === 'path'">
          <path
            :d="computeFreePathSvg(n)"
            :fill="n.closed && !n.strokeOnly ? getMaterialFill(n.mat, pubStyle) : 'none'"
            :stroke="borderColor"
            :stroke-width="n.strokeOnly ? strokeW + 0.9 : strokeW + 0.3"
            stroke-linecap="round"
            stroke-linejoin="round"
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
          <text v-if="n.label" :x="n.x + n.w / 2" :y="n.y + 8" text-anchor="middle" fill="#1f2937" :font-size="targetAb.styleOverrides?.fontSize ?? 10.5" font-weight="700">{{ n.label }}</text>
          <rect :x="n.x - 8" :y="n.y - 6" :width="n.w + 16" :height="n.h + 12" fill="transparent" />
        </g>

        <g v-else-if="n.type === 'callout'">
          <circle :cx="n.x" :cy="n.y" r="3.5" :fill="pubStyle === 'monochrome' ? '#111827' : '#ea580c'" />
          <polyline :points="`${n.x},${n.y} ${n.tx - 12},${n.ty} ${n.tx},${n.ty}`" fill="none" :stroke="borderColor" stroke-width="1.2" />
          <rect :x="n.tx" :y="n.ty - 11" :width="Math.max(82, n.text.length * 6.8 + 14)" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
          <text :x="n.tx + 7" :y="n.ty + 4" fill="#0f172a" :font-size="targetAb.styleOverrides?.fontSize ?? 11" font-weight="600">{{ n.text }}</text>
        </g>

        <g v-else-if="n.type === 'dimension'">
          <template v-for="dm in [dimMetrics(n)]" :key="n.id">
            <line :x1="n.x1 - dm.nx" :y1="n.y1 - dm.ny" :x2="n.x1 + dm.nx" :y2="n.y1 + dm.ny" :stroke="dimColor(n)" stroke-width="1" />
            <line :x1="n.x2 - dm.nx" :y1="n.y2 - dm.ny" :x2="n.x2 + dm.nx" :y2="n.y2 + dm.ny" :stroke="dimColor(n)" stroke-width="1" />
            <line
              :x1="n.x1" :y1="n.y1" :x2="n.x2" :y2="n.y2"
              :stroke="dimColor(n)" stroke-width="1.25"
              :stroke-dasharray="n.status === 'detached' ? '4 2' : 'none'"
              marker-start="url(#dimArrow)" marker-end="url(#dimArrow)"
            />
            <line
              v-if="dm.hasLeader"
              :x1="dm.mx" :y1="dm.my" :x2="dm.lx" :y2="dm.ly"
              :stroke="dimColor(n)" stroke-width="0.9" stroke-dasharray="2.5 2" opacity="0.75"
            />
            <g :data-handle="!n.locked ? 'dimLabel' : undefined" :data-id="n.id" style="cursor: move">
              <rect
                :x="dm.lx - dm.pillW / 2" :y="dm.ly - 10" :width="dm.pillW" height="20" rx="3.5"
                fill="#ffffff"
                :stroke="n.status === 'detached' ? '#dc2626' : n.status === 'missing_spec' ? '#d97706' : (pubStyle === 'monochrome' ? '#111827' : '#cbd5e1')"
                stroke-width="0.9"
              />
              <text
                :x="dm.lx" :y="dm.ly + 3.5" text-anchor="middle"
                :fill="n.status === 'detached' ? '#b91c1c' : '#0f172a'"
                :font-size="targetAb.styleOverrides?.fontSize ?? 11" font-weight="600"
              >{{ n.label }}</text>
            </g>
          </template>
        </g>

        <!-- Engineering Break Line (斷裂省略線) -->
        <g v-else-if="n.type === 'breakLine'">
          <path :d="buildBreakLinePath(n)" fill="none" stroke="#ffffff" stroke-width="6" />
          <path :d="buildBreakLinePath(n)" fill="none" :stroke="borderColor" stroke-width="1.5" stroke-linejoin="round" />
        </g>

        <!-- Section Cut Line (B–B') / Center Symmetry Line (a–a') -->
        <g v-else-if="n.type === 'sectionLine'">
          <line
            :x1="n.x1"
            :y1="n.y1"
            :x2="n.x2"
            :y2="n.y2"
            :stroke="n.kind === 'section' ? '#0f172a' : '#475569'"
            :stroke-width="n.kind === 'section' ? 1.8 : 1.2"
            stroke-dasharray="10 4 2 4"
          />
          <template v-if="n.kind === 'section'">
            <line :x1="n.x1" :y1="n.y1 - 8" :x2="n.x1" :y2="n.y1 + 8" stroke="#0f172a" stroke-width="2.2" />
            <line :x1="n.x2" :y1="n.y2 - 8" :x2="n.x2" :y2="n.y2 + 8" stroke="#0f172a" stroke-width="2.2" />
          </template>
          <text :x="n.x1 - 6" :y="n.y1 + 4" text-anchor="end" fill="#0f172a" :font-size="targetAb.styleOverrides?.fontSize ?? 11" font-weight="700">{{ n.label.split('–')[0] || 'B' }}</text>
          <text :x="n.x2 + 6" :y="n.y2 + 4" text-anchor="start" fill="#0f172a" :font-size="targetAb.styleOverrides?.fontSize ?? 11" font-weight="700">{{ n.label.split('–')[1] || "B'" }}</text>
          <rect :x="Math.min(n.x1, n.x2)" :y="Math.min(n.y1, n.y2) - 8" :width="Math.max(12, Math.abs(n.x2 - n.x1))" :height="Math.max(16, Math.abs(n.y2 - n.y1) + 16)" fill="transparent" />
        </g>

        <!-- Inset Zoom Magnifier (局部放大鏡) -->
        <g v-else-if="n.type === 'insetZoom'">
          <defs>
            <clipPath :id="`inset_clip_${n.id}`">
              <rect :x="n.viewX" :y="n.viewY" :width="n.viewW" :height="n.viewH" rx="5" />
            </clipPath>
          </defs>
          <rect
            :x="n.x"
            :y="n.y"
            :width="n.w"
            :height="n.h"
            fill="rgba(59, 78, 199, 0.06)"
            :stroke="pubStyle === 'monochrome' ? '#111827' : '#3b4ec7'"
            stroke-width="1.3"
            stroke-dasharray="4 2"
          />
          <line :x1="n.x + n.w" :y1="n.y" :x2="n.viewX" :y2="n.viewY" stroke="#64748b" stroke-width="1" stroke-dasharray="3 2" />
          <line :x1="n.x + n.w" :y1="n.y + n.h" :x2="n.viewX" :y2="n.viewY + n.viewH" stroke="#64748b" stroke-width="1" stroke-dasharray="3 2" />
          <rect :x="n.viewX" :y="n.viewY" :width="n.viewW" :height="n.viewH" rx="5" fill="#ffffff" :stroke="borderColor" stroke-width="1.6" />
          <g :clip-path="`url(#inset_clip_${n.id})`" pointer-events="none">
            <g :transform="`translate(${n.viewX - n.x * n.zoom}, ${n.viewY - n.y * n.zoom}) scale(${n.zoom})`">
              <template v-for="sn in structuralNodes" :key="`mag_${n.id}_${sn.id}`">
                <rect v-if="sn.type === 'layer'" :x="sn.x" :y="sn.y" :width="sn.w" :height="sn.h" :fill="getMaterialFill(sn.mat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
                <rect v-else-if="sn.type === 'implant'" :x="sn.x" :y="sn.y" :width="sn.w" :height="sn.h" :rx="sn.radius" :fill="getMaterialFill(sn.mat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
                <g v-else-if="sn.type === 'trench'">
                  <template v-for="mtr in [computeTrenchRender(sn, false)]" :key="sn.id">
                    <path :d="mtr.outerPath" fill="#ffffff" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
                    <path v-if="mtr.filmPath" :d="mtr.filmPath" :fill="getMaterialFill(sn.oxideMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
                    <path v-if="mtr.fillPath" :d="mtr.fillPath" :fill="getMaterialFill(sn.fillMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
                  </template>
                </g>
                <path v-else-if="sn.type === 'branch'" :d="computeBranchRender(sn).path" :fill="getMaterialFill(sn.fillMat, pubStyle)" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
                <path v-else-if="sn.type === 'path'" :d="computeFreePathSvg(sn)" :fill="sn.closed && !sn.strokeOnly ? getMaterialFill(sn.mat, pubStyle) : 'none'" :stroke="borderColor" :stroke-width="strokeW / n.zoom" />
              </template>
            </g>
          </g>
          <rect :x="n.viewX + 6" :y="n.viewY - 10" :width="Math.max(76, n.label.length * 6.5 + 12)" height="17" rx="3" fill="#0f172a" />
          <text :x="n.viewX + 12" :y="n.viewY + 2" fill="#ffffff" font-size="9.5" font-weight="700">{{ n.label }}</text>
        </g>
      </template>
    </g>

    <!-- Auto Material Legend -->
    <g v-if="!hideLegend && (targetAb.styleOverrides?.showLegend ?? store.ui.showLegend) && usedMaterials.length" pointer-events="none">
      <rect
        :x="targetAb.width - 118"
        :y="targetAb.height - (22 + usedMaterials.length * 18) - 14"
        width="104"
        :height="22 + usedMaterials.length * 18"
        rx="5"
        fill="rgba(255,255,255,0.94)"
        stroke="#cbd5e1"
        stroke-width="1"
      />
      <text
        :x="targetAb.width - 110"
        :y="targetAb.height - (22 + usedMaterials.length * 18)"
        fill="#475569"
        font-size="9.5"
        font-weight="700"
      >MATERIALS</text>
      <g v-for="(mk, idx) in usedMaterials" :key="mk">
        <rect
          :x="targetAb.width - 110"
          :y="targetAb.height - (22 + usedMaterials.length * 18) + 8 + idx * 18"
          width="12"
          height="10"
          rx="2"
          :fill="getMaterialFill(mk, pubStyle)"
          stroke="#475569"
          stroke-width="0.7"
        />
        <text
          :x="targetAb.width - 93"
          :y="targetAb.height - (22 + usedMaterials.length * 18) + 16.5 + idx * 18"
          fill="#1e293b"
          :font-size="targetAb.styleOverrides?.fontSize ?? 10"
          font-weight="500"
        >{{ MATERIALS[mk]?.short || mk }}</text>
      </g>
    </g>
  </g>
</template>
