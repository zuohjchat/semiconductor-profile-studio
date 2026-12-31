<script setup lang="ts">
import {onMounted, ref} from 'vue'
import AppIcon from './AppIcon.vue'

defineProps<{
  label: string
  eyebrow?: string
  busy?: boolean
}>()
const emit = defineEmits<{close: []}>()
const el = ref<HTMLDialogElement>()

function open() {
  if (el.value && !el.value.open) el.value.showModal()
}
function closeNative() {
  el.value?.close()
}
onMounted(open)
defineExpose({open, close: closeNative})
</script>
<template>
  <dialog ref="el" class="ui-dialog" :aria-label="label" @cancel.prevent="emit('close')">
    <header class="dialog-head">
      <div class="dialog-meta">
        <span v-if="eyebrow" class="dialog-eyebrow ui-mono">{{ eyebrow }}</span>
        <slot name="title" />
      </div>
      <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" :disabled="busy" @click="emit('close')">
        <AppIcon name="close" :size="15" />
        <span>關閉</span>
      </button>
    </header>
    <div class="dialog-body">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="dialog-foot">
      <slot name="footer" />
    </footer>
  </dialog>
</template>
<style scoped>
.ui-dialog {
  width: min(540px, calc(100vw - 24px));
  max-height: calc(100dvh - 32px);
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  overflow-wrap: anywhere;
}
.ui-dialog[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-subtle);
}
.dialog-meta {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.dialog-eyebrow {
  font-size: var(--text-xs);
  color: var(--muted);
}
.dialog-body {
  padding: 20px 22px;
  overflow-y: auto;
  display: grid;
  gap: var(--space-5);
}
.dialog-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding: 14px 22px;
  border-top: 1px solid var(--line);
  background: var(--surface-subtle);
}
@media (max-width: 600px) {
  .dialog-head, .dialog-body, .dialog-foot {
    padding-inline: 16px;
  }
}
</style>
