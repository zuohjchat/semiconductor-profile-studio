<script setup lang="ts">
defineProps<{
  title: string
  eyebrow?: string
  subtitle?: string
}>()
</script>
<template>
  <header class="page-head">
    <div class="page-head-copy">
      <p v-if="eyebrow" class="page-eyebrow">{{ eyebrow }}</p>
      <h1 class="page-title">{{ title }}</h1>
      <p v-if="subtitle" class="page-subtitle">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="page-actions">
      <slot name="actions" />
    </div>
  </header>
</template>
<style scoped>
.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
  margin-bottom: var(--space-5);
}
.page-head-copy {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.page-eyebrow {
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--accent);
}
.page-title {
  font-size: clamp(22px, 2.4vw, 28px);
  font-weight: 700;
  overflow-wrap: anywhere;
}
.page-subtitle {
  font-size: var(--text-sm);
  color: var(--muted);
  max-width: 68ch;
}
.page-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}
</style>
