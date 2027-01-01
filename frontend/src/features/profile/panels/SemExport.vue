<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { can } from '../../../shared/workspace'
import { publication, downloadSem } from '../semPublication'
import { verifyPublication, exportPublication } from '../api'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore }>()
const writable = computed(() => can('profile:read') && can('profile:write'))
const sheet = computed(() => publication(props.store.activeArtboard.value))
const authorized = ref(false)
const message = ref('')
const busy = ref(false)
let pending: AbortController | undefined

function reset() {
  pending?.abort()
  authorized.value = busy.value = false
  message.value = ''
}

watch(sheet, reset, { flush: 'sync' })
onUnmounted(reset)

async function run(format?: 'png' | 'pptx') {
  const data = sheet.value
  if (!data || busy.value || !writable.value) return
  pending = new AbortController()
  const { signal } = pending
  busy.value = true
  message.value = ''
  try {
    await verifyPublication(data.dataUrl, signal)
    signal.throwIfAborted()
    authorized.value = true
    if (format) {
      const blob = await exportPublication(data, format, signal)
      signal.throwIfAborted()
      downloadSem(blob, format)
    }
  } catch (error) {
    if (!signal.aborted) {
      authorized.value = false
      message.value = error instanceof Error ? error.message : '匯出失敗，請重新核對授權'
    }
  } finally {
    if (!signal.aborted) busy.value = false
  }
}
</script>

<template>
  <section v-if="sheet && writable" class="sec">
    <div class="sec-title">SEM 成果 · 預設關閉</div>
    <p>完整原圖（原始方向）＋ {{ sheet.lines.length }} 條正式標線，不含設計圖與候選。</p>
    <button v-if="!authorized" type="button" class="soft-btn" :disabled="busy" @click="run()">核對原圖授權</button>
    <template v-else>
      <svg :viewBox="`0 0 ${sheet.width} ${sheet.height}`" role="img" aria-label="成果圖層預覽">
        <image :href="sheet.dataUrl" :width="sheet.width" :height="sheet.height" />
        <line v-for="(line,i) in sheet.lines" :key="i" :x1="line.a.x" :y1="line.a.y"
          :x2="line.b.x" :y2="line.b.y" stroke="#ffdf35" stroke-width="2" vector-effect="non-scaling-stroke" />
      </svg>
      <p>匯出會把原圖與正式標線送到本站。標籤限 20 字英數、空格、點、底線、減號。</p>
      <button type="button" class="soft-btn" :disabled="busy" @click="run('png')">匯出 PNG</button>
      <button type="button" class="soft-btn" :disabled="busy" @click="run('pptx')">可編輯 PPTX</button>
    </template>
    <p role="status">{{ busy ? '處理中…' : message }}</p>
  </section>
</template>

<style scoped>
svg { width: 100%; max-height: 12rem; }
p { font-size: 12px; line-height: 1.5; }
</style>
