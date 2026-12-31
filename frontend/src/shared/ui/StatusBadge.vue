<script setup lang="ts">
defineProps<{
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent'
}>()
</script>
<template>
  <span class="status-badge" :class="'tone-' + (tone ?? 'neutral')">
    <span class="status-dot" aria-hidden="true" />
    <slot />
  </span>
</template>
<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--line);
  background: var(--surface-recessed);
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}
.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}
.tone-success {
  background: var(--success-soft);
  border-color: var(--success-border);
  color: var(--success);
}
.tone-warning {
  background: var(--warning-soft);
  border-color: var(--warning-border);
  color: var(--warning);
}
.tone-danger {
  background: var(--danger-soft);
  border-color: var(--danger-border);
  color: var(--danger);
}
.tone-accent {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
}
</style>
