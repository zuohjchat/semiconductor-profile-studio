<script setup lang="ts">
export interface SemanticCardItem {
  kind: 'module' | 'drawing' | 'template'
  id: string
  name: string
  version: number
  etag?: string
  reasons: string[]
  conditions: string[]
  parameters: string[]
  dependencies: string[]
  missing: string[]
  locations: string[]
  values?: string[]
}

defineProps<{
  query: string
  cards: SemanticCardItem[]
  detail: string
  busy: boolean
}>()

const emit = defineEmits<{
  'update:query': [string]
  search: [SemanticCardItem?]
}>()
</script>

<template>
  <div class="ai-search-drawer">
    <div class="ai-search-row">
      <input
        :value="query"
        class="ai-input sm"
        aria-label="規格搜尋"
        placeholder="材料、站別或規格，例如 oxide 50 nm"
        @input="emit('update:query', ($event.target as HTMLInputElement).value)"
        @keydown.enter="!$event.isComposing && emit('search')"
      />
      <button type="button" class="ai-btn" :disabled="busy" @click="emit('search')">搜尋</button>
    </div>

    <div v-if="cards.length" class="ai-card-list">
      <article v-for="c in cards" :key="c.kind + c.id + c.version" class="ai-sem-card">
        <div class="ai-sem-top">
          <div class="ai-sem-title">
            <span class="ai-kind" :class="c.kind">{{ c.kind === 'module' ? '模組' : c.kind === 'template' ? '範本' : '工程圖' }}</span>
            <strong>{{ c.name }}</strong>
            <span class="ai-ver">v{{ c.version }}</span>
          </div>
          <button type="button" class="ai-btn sm primary" :disabled="busy" @click="emit('search', c)">
            {{ c.kind === 'module' ? '引用此版' : '檢視來源' }}
          </button>
        </div>
        <div class="ai-sem-reasons">
          <span v-for="r in c.reasons.slice(0, 3)" :key="r" class="ai-tag">{{ r }}</span>
        </div>
        <div v-if="c.values?.length" class="ai-sem-mono">{{ c.values.slice(0, 2).join(' · ') }}</div>
        <div class="ai-sem-meta">
          <span v-if="c.conditions.length">條件：{{ c.conditions.join('、') }}</span>
          <span v-if="c.parameters.length">可調：{{ c.parameters.join('、') }}</span>
          <span v-if="c.missing.length" class="ai-sem-warn">缺項：{{ c.missing.join('、') }}</span>
        </div>
      </article>
    </div>

    <pre v-if="detail" class="ai-detail-pre">{{ detail }}</pre>
  </div>
</template>

<style scoped>
.ai-search-drawer { border-top: 1px solid var(--line); padding-top: 8px; display: flex; flex-direction: column; gap: 8px; }
.ai-search-row { display: flex; align-items: center; gap: 6px; }
.ai-input.sm {
  flex: 1; min-width: 0; height: 28px; padding: 0 9px; border: 1px solid var(--line-strong);
  border-radius: var(--radius); background: var(--surface-subtle); color: var(--ink); font-size: 12px; outline: none;
}
.ai-input.sm:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--focus-ring); background: var(--surface); }
.ai-btn {
  height: 28px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line-strong);
  background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; cursor: pointer; white-space: nowrap;
}
.ai-btn.sm { height: 24px; padding: 0 8px; font-size: 11px; }
.ai-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.ai-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ai-card-list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
.ai-sem-card { padding: 8px 10px; border-radius: var(--radius); border: 1px solid var(--line); background: var(--surface-subtle); display: flex; flex-direction: column; gap: 4px; }
.ai-sem-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.ai-sem-title { display: flex; align-items: center; gap: 5px; font-size: 12px; min-width: 0; }
.ai-sem-title strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ai-kind { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: var(--radius-pill); background: var(--surface-recessed); color: var(--ink-secondary); }
.ai-kind.module { background: var(--accent-soft); color: var(--accent); }
.ai-kind.template { background: var(--success-soft); color: var(--success); }
.ai-ver { font-family: var(--font-mono); font-size: 10.5px; padding: 1px 5px; border-radius: var(--radius-sm); background: var(--surface-recessed); color: var(--muted); }
.ai-sem-reasons { display: flex; flex-wrap: wrap; gap: 4px; }
.ai-tag { font-size: 10.5px; padding: 1px 6px; border-radius: var(--radius-sm); background: var(--surface); border: 1px solid var(--line); color: var(--ink-secondary); }
.ai-sem-mono { font-family: var(--font-mono); font-size: 11px; color: var(--ink); }
.ai-sem-meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; color: var(--muted); }
.ai-sem-warn { color: var(--warning); font-weight: 600; }
.ai-detail-pre { margin: 0; max-height: 140px; overflow: auto; padding: 8px; border-radius: var(--radius-sm); background: var(--surface-recessed); font-family: var(--font-mono); font-size: 11px; }
</style>
