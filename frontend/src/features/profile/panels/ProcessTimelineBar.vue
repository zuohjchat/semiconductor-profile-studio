<script setup lang="ts">
import { computed } from 'vue'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

const props = defineProps<{
  timeline: ProcessTimelineState
  activeStepIndex: number
}>()
const emit = defineEmits<{
  (e: 'prev-next', dir: -1 | 1): void
  (e: 'jump-next-ng'): void
}>()

const flow = computed(() => props.timeline.flow.value)
const tl = computed(() => props.timeline.timeline.value)
const checks = computed(() => props.timeline.designChecks.value)
const activeStepMeta = computed(() => props.timeline.activeResolvedStep.value)
</script>

<template>
  <div v-if="flow && tl" class="pt-bar">
    <button
      type="button"
      class="pt-toggle"
      :title="timeline.dockExpanded.value ? '收合時間軸' : '展開製程時間軸'"
      @click="timeline.dockExpanded.value = !timeline.dockExpanded.value"
    >
      {{ timeline.dockExpanded.value ? '▾' : '▸' }} 製程 ({{ tl.steps.length }} 站)
    </button>

    <span v-if="flow.product?.productCode" class="pt-prod-chip" :title="flow.product.deviceStructure || flow.name">
      {{ flow.product.productCode }}
    </span>

    <select
      class="pt-sel"
      :value="flow.activeVariantId"
      aria-label="切換實驗方案"
      @change="timeline.selectVariant(($event.target as HTMLSelectElement).value)"
    >
      <option v-for="v in flow.variants" :key="v.id" :value="v.id">{{ v.name }}</option>
    </select>

    <select
      class="pt-sel"
      :value="flow.activeSectionId"
      aria-label="切換剖面切面"
      @change="timeline.selectSection(($event.target as HTMLSelectElement).value)"
    >
      <option v-for="sec in flow.sections" :key="sec.id" :value="sec.id">切面 {{ sec.name }}</option>
    </select>

    <div class="pt-nav">
      <button type="button" class="pt-mini" title="上一站" @click="emit('prev-next', -1)">‹</button>
      <span class="pt-cur" :title="activeStepMeta ? `${activeStepMeta.stepCode} ${activeStepMeta.stepName}` : 'Final Profile'">
        <template v-if="flow.activeStepId === 'final'">★ Final Profile</template>
        <template v-else-if="activeStepMeta">
          <span class="pt-idx">#{{ activeStepIndex + 1 }}/{{ tl.steps.length }}</span>
          {{ activeStepMeta.stepCode }} · {{ activeStepMeta.stepName }}
        </template>
      </span>
      <button type="button" class="pt-mini" title="下一站" @click="emit('prev-next', 1)">›</button>
    </div>

    <div v-if="flow.activeStepId !== 'final'" class="pt-phase" role="group" aria-label="站點檢視階段">
      <button type="button" :class="{ active: flow.viewPhase === 'before' }" @click="timeline.selectStep(flow.activeStepId, 'before')">進站</button>
      <button type="button" :class="{ active: flow.viewPhase === 'delta' }" @click="timeline.selectStep(flow.activeStepId, 'delta')">變更</button>
      <button type="button" :class="{ active: flow.viewPhase === 'after' }" @click="timeline.selectStep(flow.activeStepId, 'after')">出站</button>
    </div>

    <button
      type="button"
      class="pt-final-btn"
      :class="{ active: flow.activeStepId === 'final', incomplete: !tl.finalView.isComplete }"
      :title="tl.finalView.gapSummary || '跳至 Final Profile'"
      @click="timeline.selectStep('final')"
    >
      ★ Final{{ tl.finalView.isComplete ? '' : ' ⚠' }}
    </button>

    <button
      v-if="checks.ngCount > 0"
      type="button"
      class="pt-chk-pill ng"
      title="點擊依序跳轉至 NG 站點"
      @click="emit('jump-next-ng')"
    >
      {{ checks.statusBanner }} ↦
    </button>
    <span
      v-else-if="checks.results.length"
      class="pt-chk-pill"
      :class="{ ok: checks.allCheckedPassed }"
      @click="timeline.dockExpanded.value = true"
    >
      {{ checks.statusBanner }}
    </span>
  </div>
</template>

<style scoped>
.pt-bar { display: flex; align-items: center; gap: 6px; height: 34px; padding: 0 10px; overflow-x: auto; }
.pt-toggle { border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; font-weight: 700; height: 24px; padding: 0 8px; cursor: pointer; white-space: nowrap; }
.pt-prod-chip { font-family: var(--font-mono); font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: var(--surface-subtle); border: 1px solid var(--line); color: var(--muted); white-space: nowrap; }
.pt-sel { height: 24px; padding: 0 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; }
.pt-nav { display: flex; align-items: center; gap: 4px; min-width: 0; }
.pt-idx { font-family: var(--font-mono); font-size: 10px; color: var(--muted); margin-right: 4px; }
.pt-cur { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: var(--ink); }
.pt-mini { height: 22px; padding: 0 7px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface-subtle); color: var(--ink); font-size: 10.5px; cursor: pointer; white-space: nowrap; }
.pt-phase { display: inline-flex; border: 1px solid var(--line); border-radius: 5px; overflow: hidden; flex-shrink: 0; }
.pt-phase button { border: none; background: var(--surface-subtle); color: var(--muted); font-size: 10.5px; height: 22px; padding: 0 7px; cursor: pointer; }
.pt-phase button.active { background: var(--accent); color: var(--accent-ink); font-weight: 700; }
.pt-final-btn { margin-left: auto; height: 24px; padding: 0 9px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; }
.pt-final-btn.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.pt-final-btn.incomplete { border-color: rgba(217, 119, 6, 0.6); }
.pt-chk-pill { border: none; font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 99px; background: var(--surface-subtle); color: var(--muted); cursor: pointer; white-space: nowrap; }
.pt-chk-pill.ng { background: rgba(220, 38, 38, 0.16); color: #dc2626; }
.pt-chk-pill.ok { background: rgba(16, 185, 129, 0.14); color: #059669; }
</style>
