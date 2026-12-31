<script setup lang="ts">
export type IconName =
  | 'menu' | 'close' | 'collapse' | 'expand' | 'search' | 'plus'
  | 'download' | 'upload' | 'refresh' | 'file' | 'check' | 'alert'
  | 'info' | 'lock' | 'logout' | 'login' | 'wifi-off' | 'chevron-left'
  | 'chevron-right' | 'folder' | 'layers' | 'shield' | 'user' | 'inbox'

defineProps<{name: IconName; size?: number}>()
</script>
<template>
  <svg
    class="ui-icon"
    :width="size ?? 16"
    :height="size ?? 16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'menu'"><path d="M4 7h16M4 12h16M4 17h16"/></template>
    <template v-else-if="name === 'close'"><path d="M18 6 6 18M6 6l12 12"/></template>
    <template v-else-if="name === 'collapse'"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 10l-2 2 2 2"/></template>
    <template v-else-if="name === 'expand'"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M14 10l2 2-2 2"/></template>
    <template v-else-if="name === 'search'"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></template>
    <template v-else-if="name === 'plus'"><path d="M12 5v14M5 12h14"/></template>
    <template v-else-if="name === 'download'"><path d="M12 4v11m0 0-4-4m4 4 4-4M4 19h16"/></template>
    <template v-else-if="name === 'upload'"><path d="M12 15V4m0 0-4 4m4-4 4 4M4 19h16"/></template>
    <template v-else-if="name === 'refresh'"><path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7"/></template>
    <template v-else-if="name === 'file'"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></template>
    <template v-else-if="name === 'check'"><path d="m5 12 5 5L20 7"/></template>
    <template v-else-if="name === 'alert'"><path d="M12 9v4m0 4h.01M10.3 3.9 2.7 17.5A2 2 0 0 0 4.4 20h15.2a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"/></template>
    <template v-else-if="name === 'info'"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/></template>
    <template v-else-if="name === 'lock'"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></template>
    <template v-else-if="name === 'logout'"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></template>
    <template v-else-if="name === 'login'"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/></template>
    <template v-else-if="name === 'wifi-off'"><path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.6M16.7 11a10 10 0 0 1 2.3 2M12 20h.01"/></template>
    <template v-else-if="name === 'chevron-left'"><path d="m15 18-6-6 6-6"/></template>
    <template v-else-if="name === 'chevron-right'"><path d="m9 18 6-6-6-6"/></template>
    <template v-else-if="name === 'folder'"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></template>
    <template v-else-if="name === 'layers'"><path d="m12 3 9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5"/></template>
    <template v-else-if="name === 'shield'"><path d="M12 3 4 6v6c0 5 3.4 8.4 8 9.5 4.6-1.1 8-4.5 8-9.5V6z"/></template>
    <template v-else-if="name === 'user'"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></template>
    <template v-else-if="name === 'inbox'"><path d="M4 13h4l2 3h4l2-3h4"/><path d="M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/></template>
  </svg>
</template>
<style scoped>
.ui-icon {
  flex: none;
  display: inline-block;
  vertical-align: middle;
}
</style>
