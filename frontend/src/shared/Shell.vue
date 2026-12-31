<script setup lang="ts">
import {computed, nextTick, onMounted, onUnmounted, ref, watchEffect} from 'vue'
import AppIcon from './ui/AppIcon.vue'
import BannerNotice from './ui/BannerNotice.vue'
import StatePanel from './ui/StatePanel.vue'
import {
  InvalidSession, can, dirty, identity, offline, resetWorkspace, revision, scope, sessionNotice, type Page, type Product, type User
} from './workspace'
import {clearStorage, prepare, saved, snapshotDrafts, takeRoute} from './recovery'

const props = defineProps<{product: Product; session: () => Promise<User | null>; simulate?: boolean}>()
const visible = computed(() => props.product.pages.filter(p => can(p.permission)))
const grouped = computed(() => {
  const groups: {label: string; items: {page: Page; index: number}[]}[] = []
  visible.value.forEach((page, index) => {
    const label = page.group ?? ''
    const existing = groups.find(g => g.label === label)
    if (existing) existing.items.push({page, index})
    else groups.push({label, items: [{page, index}]})
  })
  return groups
})

const hash = ref(location.hash)
const routePath = computed(() => hash.value.replace(/^#\/?/, '').split('?')[0])
const current = computed(() => !routePath.value ? visible.value[0]
  : props.product.pages.find(p => p.path === routePath.value))
const narrow = matchMedia('(max-width: 900px)')
const isNarrow = ref(narrow.matches)
const drawerOpen = ref(false)
const collapsed = ref(false)
const loading = ref(true)
const error = ref('')
const expired = ref(false)
let expiredPath = ''
let verification = 0
const content = ref<HTMLElement>()
let timer: number | undefined

const initials = computed(() => (identity.value?.name?.trim() || 'U').slice(0, 2).toUpperCase())
const navVisible = computed(() => !!identity.value && !expired.value && (!isNarrow.value || drawerOpen.value))
const pageFull = computed(() => !!identity.value && !expired.value && !!current.value && can(current.value.permission) && current.value.width === 'full')
const pageCanvas = computed(() => !!identity.value && !expired.value && !!current.value && can(current.value.permission) && current.value.width === 'canvas')

const reveal = () => nextTick(() => document.querySelector('nav [aria-current]')?.scrollIntoView({block: 'nearest', inline: 'nearest'}))
function onViewport() {
  isNarrow.value = narrow.matches
  if (!narrow.matches) drawerOpen.value = false
}
function toggleMenu() {
  if (isNarrow.value) drawerOpen.value = !drawerOpen.value
  else collapsed.value = !collapsed.value
  reveal()
}
const closeDrawer = () => { drawerOpen.value = false }
function navigate() {
  const previousPath = current.value?.path ?? ''
  if (dirty() && !confirm('有未儲存內容，確定離開？')) {
    history.replaceState(null, '', location.pathname + location.search + hash.value)
    return
  }
  hash.value = location.hash
  const nextPath = current.value?.path ?? ''
  if (identity.value && nextPath !== previousPath) prepare(identity.value, nextPath)
  if (isNarrow.value) drawerOpen.value = false
  if (nextPath !== previousPath) nextTick(() => { reveal(); content.value?.focus() })
}
function invalidate(user?: User) {
  verification++
  clearInterval(timer)
  drawerOpen.value = false
  resetWorkspace(user)
  nextTick(() => content.value?.focus())
}
function expireSession() {
  if (!identity.value) return
  expiredPath = current.value?.path ?? ''
  snapshotDrafts()
  expired.value = true
  invalidate()
}
function unload(event: BeforeUnloadEvent) {
  if (identity.value && dirty()) event.preventDefault()
}
function accept(user: User) {
  const previous = identity.value
  if (previous && scope(previous) === scope(user) && previous.context === user.context) {
    identity.value = user
    offline.value = false
    return
  }
  if (previous) clearStorage()
  invalidate(user)
  expired.value = false
  saved.value = false
  prepare(user, current.value?.path ?? '')
  if (previous) sessionNotice.value = '帳號、登入或權限已變更，已清除舊工作區。請核對先前送出結果。'
  if (!props.simulate) timer = window.setInterval(verifyHeartbeat, 60000)
}
async function verifyHeartbeat() {
  if (!identity.value) return
  const token = ++verification
  try {
    const user = await props.session()
    if (token !== verification) return
    if (!user) return expireSession()
    accept(user)
  } catch (failure) {
    if (token !== verification) return
    if (failure instanceof InvalidSession) forbidden()
    else offline.value = true
  }
}
async function connect() {
  const token = ++verification
  loading.value = true
  error.value = ''
  try {
    const user = await props.session()
    if (token !== verification) return
    if (user) accept(user)
    else expired.value = false
  } catch {
    if (token !== verification) return
    error.value = '無法取得身分，請確認網路連線與服務設定'
  }
  loading.value = false
  reveal()
}
function forbidden() {
  clearStorage()
  invalidate()
  error.value = '權限不足或登入已改變，請重試以重新確認身分。'
}
function login() {
  if (props.simulate) return connect()
  const target = hash.value || (expiredPath ? '#/' + expiredPath : '')
  try { if (target) sessionStorage.setItem('return-route', target) } catch { /* storage disabled */ }
  location.assign('/api/login')
}
function onLogout(event: Event) {
  if (dirty() && !confirm('登出會捨棄未儲存的輸入與選檔，確定登出？')) {
    event.preventDefault()
    return
  }
  clearStorage()
  invalidate()
  error.value = '若未完成登出，請重新確認身分後再試。'
}
function resume(event: PageTransitionEvent) {
  if (event.persisted) connect()
}
function suspend() {
  invalidate()
  loading.value = true
}
function focus() {
  if (!props.simulate) verifyHeartbeat()
}
watchEffect(() => {
  document.title = [current.value?.title, props.product.name].filter(Boolean).join(' · ')
})
onMounted(() => {
  const route = takeRoute()
  if (!hash.value && route?.startsWith('#/')) {
    history.replaceState(null, '', route)
    hash.value = route
  }
  narrow.addEventListener('change', onViewport)
  window.addEventListener('hashchange', navigate)
  window.addEventListener('expired', expireSession)
  window.addEventListener('forbidden', forbidden)
  window.addEventListener('focus', focus)
  window.addEventListener('pagehide', suspend)
  window.addEventListener('pageshow', resume)
  if (props.simulate) window.addEventListener('session-change', connect)
  window.addEventListener('beforeunload', unload)
  connect()
})
onUnmounted(() => {
  invalidate()
  narrow.removeEventListener('change', onViewport)
  window.removeEventListener('hashchange', navigate)
  window.removeEventListener('expired', expireSession)
  window.removeEventListener('forbidden', forbidden)
  window.removeEventListener('focus', focus)
  window.removeEventListener('pagehide', suspend)
  window.removeEventListener('pageshow', resume)
  window.removeEventListener('session-change', connect)
  window.removeEventListener('beforeunload', unload)
})
</script>
<template>
  <div class="shell" :class="[product.layout, {locked: !identity, collapsed: product.layout === 'side' && collapsed, 'drawer-open': drawerOpen, 'page-full': pageFull, 'page-canvas': pageCanvas}]">
    <header class="topbar">
      <div class="topbar-start">
        <button v-if="identity && (isNarrow || product.layout === 'side')" type="button" class="ui-btn ui-btn-ghost ui-btn-sm menu-btn" aria-controls="pages" :aria-expanded="isNarrow ? drawerOpen : !collapsed" @click="toggleMenu">
          <AppIcon :name="isNarrow ? 'menu' : (collapsed ? 'expand' : 'collapse')" :size="17" /><span class="menu-label">選單</span>
        </button>
        <a class="brand" :href="visible[0] ? '#/' + visible[0].path : '#/'">
          <span class="brand-mark" aria-hidden="true"><AppIcon name="layers" :size="15" /></span>
          <span class="brand-name">{{ product.name }}</span>
        </a>
        <span v-if="identity && product.layout === 'side' && current && !isNarrow" class="crumb" aria-hidden="true">
          <span class="crumb-sep">/</span><span>{{ current.title }}</span>
        </span>
      </div>
      <form id="logout" method="post" action="/api/logout" @submit="onLogout" hidden />
      <div v-if="pageCanvas" id="topbar-workbench" class="topbar-workbench" />
      <div v-if="identity" class="topbar-end">
        <span v-if="identity.local" class="demo-pill" title="本機示範模式，僅限合成資料">本機示範</span>
        <span class="user-chip" :title="identity.name">
          <span class="user-avatar" aria-hidden="true">{{ initials }}</span><span class="user-name">{{ identity.name }}</span>
        </span>
        <button v-if="!identity.local" form="logout" type="submit" class="ui-btn ui-btn-ghost ui-btn-sm"><AppIcon name="logout" :size="14" /><span>登出</span></button>
      </div>
    </header>

    <div v-if="identity && isNarrow && drawerOpen" class="drawer-backdrop" @click="closeDrawer" />

    <nav id="pages" v-show="navVisible" class="nav-shell" aria-label="主要功能" @keydown.esc="closeDrawer">
      <div v-if="isNarrow" class="drawer-head">
        <span class="brand-name">{{ product.name }}</span>
        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" aria-label="關閉選單" @click="closeDrawer"><AppIcon name="close" :size="16" /></button>
      </div>
      <div class="nav-scroll">
        <div v-for="group in grouped" :key="group.label" class="nav-group">
          <div v-if="group.label && (isNarrow || (product.layout === 'side' && !collapsed))" class="nav-group-label">{{ group.label }}</div>
          <a v-for="{page, index} in group.items" :key="page.path" class="nav-link" :href="'#/' + page.path" :title="page.title" :aria-current="page === current ? 'page' : undefined" @click="isNarrow && closeDrawer()">
            <span class="nav-index ui-mono">{{ String(index + 1).padStart(2, '0') }}</span><span class="nav-title">{{ page.title }}</span>
          </a>
        </div>
      </div>
      <div v-if="identity && (isNarrow || (product.layout === 'side' && !collapsed))" class="nav-foot">
        <span class="nav-foot-note">{{ identity.local ? '僅限合成資料 · 本機模式' : '企業身分已驗證' }}</span>
      </div>
    </nav>

    <div class="content" ref="content" tabindex="-1">
      <div class="content-inner">
        <BannerNotice v-if="offline && !expired" tone="warning" title="暫時無法連線至伺服器">
          目前無法確認登入狀態，暫停送出資料。您的輸入已保留於畫面，恢復連線後即可繼續。
          <template #actions>
            <button type="button" class="ui-btn ui-btn-sm" @click="verifyHeartbeat">重新連線</button>
          </template>
        </BannerNotice>

        <BannerNotice v-if="sessionNotice && !expired" tone="info" role="status">
          {{ sessionNotice }}
          <template #actions>
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" @click="sessionNotice = ''">知道了</button>
          </template>
        </BannerNotice>

        <StatePanel v-if="loading" loading title="正在確認登入狀態" description="請稍候，系統正在驗證您的存取權限。" />

        <StatePanel v-else-if="error" icon="wifi-off" tone="danger" title="無法取得身分" :description="error">
          <template #actions>
            <button type="button" class="ui-btn ui-btn-primary" @click="connect">重試</button>
          </template>
        </StatePanel>

        <StatePanel
          v-else-if="!identity || expired"
          icon="lock"
          tone="warning"
          :title="expired ? '登入階段已逾時' : '需要驗證企業身分'"
          :description="saved
            ? '已暫存登錄的文字，限本分頁 30 分鐘內以相同帳號與權限恢復。附件未保存，請核對已送出的操作。'
            : '請重新登入。未暫存的輸入與附件無法還原，請核對已送出的操作。'"
        >
          <template #actions>
            <button type="button" class="ui-btn ui-btn-primary" @click="login">
              <AppIcon name="login" :size="15" />
              <span>企業登入</span>
            </button>
          </template>
        </StatePanel>

        <template v-else>
          <StatePanel
            v-if="!current || !can(current.permission)"
            icon="shield"
            tone="danger"
            :title="!visible.length || current ? '沒有使用權限' : '查無此頁'"
            :description="!visible.length || current
              ? '目前帳號未被授予此功能的存取權限，請洽產品負責人。'
              : '您輸入的頁面路徑不存在或已移除。'"
          >
            <template v-if="visible.length" #actions>
              <a class="ui-btn ui-btn-primary" :href="'#/' + visible[0].path">返回首頁</a>
            </template>
          </StatePanel>
          <component v-else :is="current.component" :key="revision + ':' + current.path" :title="current.title" />
        </template>
      </div>
    </div>
  </div>
</template>
