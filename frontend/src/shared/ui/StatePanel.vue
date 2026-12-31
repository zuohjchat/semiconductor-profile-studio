<script setup lang="ts">
import AppIcon, {type IconName} from './AppIcon.vue'

defineProps<{
  icon?: IconName
  title: string
  description?: string
  tone?: 'neutral' | 'danger' | 'warning'
  loading?: boolean
}>()
</script>
<template>
  <div
    class="state-panel"
    :class="['tone-' + (tone ?? 'neutral'), {loading}]"
    :role="tone === 'danger' || tone === 'warning' ? 'alert' : 'status'"
  >
    <div v-if="loading" class="spinner" aria-hidden="true" />
    <div v-else-if="icon" class="state-icon">
      <AppIcon :name="icon" :size="22" />
    </div>
    <h2 class="state-title">{{ title }}</h2>
    <p v-if="description" class="state-desc">{{ description }}</p>
    <div v-if="$slots.default" class="state-extra"><slot /></div>
    <div v-if="$slots.actions" class="state-actions"><slot name="actions" /></div>
  </div>
</template>
<style scoped>
.state-panel {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 8px;
  padding: 40px 24px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  border: 1px solid var(--line);
}
.state-icon {
  width: 44px;
  height: 44px;
  border-radius: var(--radius);
  display: grid;
  place-items: center;
  background: var(--surface-recessed);
  color: var(--muted);
  margin-bottom: 4px;
}
.tone-danger .state-icon {
  background: var(--danger-soft);
  color: var(--danger);
}
.tone-warning .state-icon {
  background: var(--warning-soft);
  color: var(--warning);
}
.state-title {
  font-size: var(--text-md);
  font-weight: 700;
  color: var(--ink);
}
.state-desc {
  font-size: var(--text-sm);
  color: var(--muted);
  max-width: 48ch;
  overflow-wrap: anywhere;
}
.state-extra {
  width: min(520px, 100%);
  margin-top: 6px;
}
.state-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  margin-top: 10px;
}
.spinner {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2.5px solid var(--line-strong);
  border-top-color: var(--accent);
  animation: spin 0.75s linear infinite;
  margin-bottom: 4px;
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
