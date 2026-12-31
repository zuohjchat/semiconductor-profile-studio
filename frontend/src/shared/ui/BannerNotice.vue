<script setup lang="ts">
import AppIcon, {type IconName} from './AppIcon.vue'

const props = defineProps<{
  tone?: 'info' | 'success' | 'warning' | 'danger'
  role?: 'status' | 'alert'
  title?: string
}>()

const iconMap: Record<NonNullable<typeof props.tone>, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'wifi-off',
  danger: 'alert',
}
</script>
<template>
  <div
    class="banner"
    :class="'tone-' + (tone ?? 'info')"
    :role="role ?? (tone === 'danger' || tone === 'warning' ? 'alert' : 'status')"
  >
    <AppIcon :name="iconMap[tone ?? 'info']" :size="17" class="banner-icon" />
    <div class="banner-body">
      <strong v-if="title" class="banner-title">{{ title }}</strong>
      <slot />
      <span v-if="$slots.actions" class="banner-actions">
        <slot name="actions" />
      </span>
    </div>
  </div>
</template>
<style scoped>
.banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 11px 14px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-size: var(--text-sm);
  line-height: 1.5;
}
.banner-icon {
  flex: none;
}
.banner-body {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px var(--space-3);
  overflow-wrap: anywhere;
}
.banner-title {
  font-weight: 700;
  width: 100%;
}
.banner-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  margin-left: auto;
}
.tone-info {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--ink);
}
.tone-info .banner-icon { color: var(--accent); }
.tone-success {
  background: var(--success-soft);
  border-color: var(--success-border);
  color: var(--ink);
}
.tone-success .banner-icon { color: var(--success); }
.tone-warning {
  background: var(--warning-soft);
  border-color: var(--warning-border);
  color: var(--ink);
}
.tone-warning .banner-icon { color: var(--warning); }
.tone-danger {
  background: var(--danger-soft);
  border-color: var(--danger-border);
  color: var(--danger);
}
@media (max-width: 640px) {
  .banner {
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .banner-actions {
    width: 100%;
    padding-left: 29px;
  }
}
</style>
