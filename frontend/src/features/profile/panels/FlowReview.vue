<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { FlowDraft } from '../api'

const props = defineProps<{ flow: FlowDraft; busy: boolean; stale: boolean }>()
const emit = defineEmits<{
  close: []
  preview: [flow: FlowDraft]
  locate: [id: string]
}>()
const dialog = ref<HTMLDialogElement>()
const groups = ref([...props.flow.groups])
const width = ref(props.flow.widthUm)
const left = ref(props.flow.openingX)
const stop = ref(props.flow.etchStop ?? '')
const moduleId = ref(props.flow.pin?.id ?? '')
const version = ref(props.flow.pin?.version ?? 1)
const missing = computed(() => [
  !(Number(width.value) > 0) && '槽寬',
  !(Number(left.value) >= 80 && Number(left.value) <= 490) && '開口左緣',
  !stop.value.trim() && '回蝕終點',
].filter(Boolean))

function preview() {
  const updated: FlowDraft = {
    rows: props.flow.rows, groups: groups.value,
    widthUm: Number(width.value) || undefined, openingX: Number(left.value) || undefined,
    etchStop: stop.value.trim() || undefined, suppliedBy: 'operator',
    pin: moduleId.value.trim() ? { id: moduleId.value.trim(), version: version.value } : undefined,
  }
  emit('preview', updated)
}

function locate(operation: string) {
  const group = operation === 'EPI' ? 'epi' : operation === 'Poly Dep' ? 'poly' : 'gate'
  if (props.flow.groups.includes(group)) emit('locate', 'flow_' + group)
}
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" aria-label="Flow 來源與補值" @cancel.prevent="!busy && emit('close')" @keydown.stop>
    <form @submit.prevent="preview">
      <header><strong>SiC Double Trench · 關鍵站</strong>
        <button type="button" :disabled="busy" @click="emit('close')">關閉</button></header>
      <p role="status">{{ missing.length ? '待補 · ' + missing.join('、') : '已填入三項，請核對來源' }}</p>
      <p>槽寬和位置齊全才可選 Gate。畫布比例、材料配色與輪廓為示意。回蝕終點只記錄，不推演回蝕後形狀。</p>
      <fieldset :disabled="busy">
        <legend>本次預覽</legend>
        <label><input v-model="groups" type="checkbox" value="epi">EPI</label>
        <label><input v-model="groups" type="checkbox" value="poly">Poly Dep</label>
        <label><input v-model="groups" type="checkbox" value="gate">Gate + GOX</label>
        <label><input v-model="groups" type="checkbox" value="reference">固定版參考模組</label>
      </fieldset>
      <fieldset :disabled="busy">
        <legend>{{ flow.suppliedBy === 'operator' ? '上次人工確認' : '外部建議或待補' }}</legend>
        <label>槽寬 μm <input v-model.number="width" type="number" min="0.000001" max="1000" step="any" :required="groups.includes('gate')"></label>
        <label>開口左緣 px <input v-model.number="left" type="number" min="80" max="490" step="any" :required="groups.includes('gate')"></label>
        <label>回蝕終點 <input v-model="stop" maxlength="120"></label>
        <label>模組 ID <input v-model="moduleId" :required="groups.includes('reference')" pattern="[A-Za-z0-9_\-]{1,80}"></label>
        <label>版號 <input v-model.number="version" type="number" min="1" :required="groups.includes('reference')"></label>
      </fieldset>
      <table>
        <caption>外部提供的表列資料 · 點站號定位已預覽群組</caption>
        <tbody>
          <tr v-for="row in flow.rows" :key="row.station">
            <td><button type="button" @click="locate(row.operation)">{{ row.station }}</button></td>
            <td>{{ row.text }}</td><td>{{ row.value }} {{ row.unit }}</td><td>{{ row.sheet }}!{{ row.cells }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="stale">基準已變更，請先處理目前候選。</p>
      <p>重建成功後會捨棄上一份候選，原圖仍須另按採用才更新。</p>
      <button :disabled="!groups.length || busy || stale">確認補值並重建所選 Ghost</button>
    </form>
  </dialog>
</template>

<style scoped>
dialog { color:var(--ink); background:var(--surface); border:1px solid var(--line-strong); border-radius:12px;
  width:min(610px,92vw); max-height:85vh; overflow:auto; font-size:13px; margin:auto; }
dialog::backdrop { background:var(--backdrop); }
form { display:grid; gap:10px; }
header,fieldset { display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between; }
fieldset,button,input { border:1px solid var(--line-strong); border-radius:6px; padding:6px; }
input,button { color:inherit; background:var(--surface-subtle); font:inherit; }
input[type=number] { width:80px; }
button { cursor:pointer; }
button:disabled { opacity:.6; }
table { overflow-wrap:anywhere; }
p,caption { margin:0; text-align:left; }
</style>
