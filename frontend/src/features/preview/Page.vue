<script setup lang="ts">
import {onMounted, ref} from 'vue'
import AppIcon from '../../shared/ui/AppIcon.vue'
import PageHeader from '../../shared/ui/PageHeader.vue'
import {protect} from '../../shared/workspace'
import {registerDraft, restoreDraft} from '../../shared/recovery'

const props = defineProps<{title: string}>()
const draft = ref('')
const draftKey = 'preview.' + props.title

protect(() => !!draft.value)
registerDraft({
  key: draftKey,
  get: () => draft.value ? {draft: draft.value} : null
})

onMounted(() => {
  const restored = restoreDraft(draftKey)
  if (restored?.draft) draft.value = restored.draft
})
</script>
<template>
  <main class="preview-page">
    <PageHeader
      :title="title"
      eyebrow="工作流程預覽 · 尚未連接正式資料"
      subtitle="這是一份可互動的工作草圖。您可以在此先記錄操作步驟與欄位構想，確認後交由 Copilot 建立正式功能。"
    />
    <section class="draft-card ui-surface">
      <label class="ui-field">
        <span class="ui-label">這一步要完成什麼？</span>
        <textarea
          v-model="draft"
          class="ui-textarea"
          placeholder="例如：值班同仁下班前填寫未完成工單、標記優先順序，並交給下一班接手確認…"
        />
      </label>
      <footer class="draft-foot">
        <span class="ui-muted">
          <AppIcon name="info" :size="14" />
          限合成文字。逾時嘗試暫存 30 分鐘，限本分頁同帳號與權限還原。
        </span>
        <button type="button" class="ui-btn ui-btn-sm" :disabled="!draft" @click="draft = ''">
          清空草稿
        </button>
      </footer>
    </section>
  </main>
</template>
<style scoped>
.preview-page {
  display: grid;
  gap: var(--space-4);
  max-width: 820px;
}
.draft-card {
  padding: var(--space-5);
  display: grid;
  gap: var(--space-4);
}
.draft-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
}
</style>
