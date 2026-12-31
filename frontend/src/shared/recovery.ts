import {onUnmounted, shallowRef} from 'vue'
import {can, identity, revision, scope, sessionNotice, type User} from './workspace'

type Fields = Record<string, string>
type Adapter = {key: string; permission?: string; get: () => Fields | null}
type Entry = {scope: string; route: string; savedAt: number; items: Record<string, Fields>}
const draft = 'foundry.draft.recovery'
const cache = 'foundry.query'
const ttl = 30 * 60 * 1000
const adapters = new Set<Adapter>()
let route = ''
export const saved = shallowRef(false)
let expiry: number | undefined

export function remove(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* storage disabled */ }
}
export function takeRoute() {
  try { return sessionStorage.getItem('return-route') }
  catch { return null }
  finally { remove('return-route') }
}
export function clearStorage() {
  saved.value = false
  clearTimeout(expiry)
  for (const key of [draft, cache, 'return-route']) remove(key)
}

function load(key: string): Entry | undefined {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return
    const entry = JSON.parse(raw)
    const age = Date.now() - entry.savedAt
    if (Number.isSafeInteger(entry.savedAt) && age >= 0 && age < ttl &&
        typeof entry.scope === 'string' && typeof entry.route === 'string' &&
        entry.items && typeof entry.items === 'object' && !Array.isArray(entry.items) &&
        Object.values(entry.items).every(item => item && typeof item === 'object' &&
          !Array.isArray(item) && Object.values(item).every(v => typeof v === 'string'))) return entry
  } catch { /* discard unreadable or legacy data */ }
  remove(key)
}

function store(key: string, entry: Entry) {
  try {
    sessionStorage.setItem(key, JSON.stringify(entry))
    return true
  } catch {
    remove(key)
    return false
  }
}

export function prepare(user: User, path: string) {
  route = path
  const entry = load(draft)
  if (entry && (entry.scope !== scope(user) || entry.route !== path)) {
    remove(draft)
    sessionNotice.value = '帳號、權限或頁面已變更，先前帳號的暫存輸入已清除。'
  }
  const query = load(cache)
  if (query && query.scope !== JSON.stringify([scope(user), user.context])) remove(cache)
}

export function queryState(key: string) {
  const user = identity.value!
  const owner = JSON.stringify([scope(user), user.context])
  const previous = load(cache)
  const data = previous?.scope === owner && previous.route === route ? previous.items[key] : undefined
  const version = revision.value
  const path = route
  return {
    data,
    save(fields: Fields) {
      if (version !== revision.value || route !== path) return
      store(cache, {scope: owner, route: path, savedAt: Date.now(), items: {[key]: fields}})
    }
  }
}

export function registerDraft(adapter: Adapter) {
  adapters.add(adapter)
  onUnmounted(() => adapters.delete(adapter))
}

export function snapshotDrafts() {
  clearStorage()
  const items: Record<string, Fields> = Object.create(null)
  try {
    for (const adapter of adapters) {
      if (!can(adapter.permission)) continue
      const data = adapter.get()
      if (data) items[adapter.key] = data
    }
  } catch { return }
  if (!identity.value || !Object.keys(items).length) return
  saved.value = store(draft, {scope: scope(identity.value), route, savedAt: Date.now(), items})
  if (saved.value) expiry = window.setTimeout(() => {
    saved.value = false
    remove(draft)
  }, ttl)
}

export function restoreDraft(key: string, permission?: string) {
  const user = identity.value
  const entry = load(draft)
  if (!user || !entry || entry.scope !== scope(user) || entry.route !== route) return
  if (!Object.hasOwn(entry.items, key)) return
  const data = entry.items[key]
  delete entry.items[key]
  if (Object.keys(entry.items).length) store(draft, entry)
  else remove(draft)
  if (!can(permission)) return
  sessionNotice.value = '已自動還原暫存輸入。請核對最新資料與先前送出結果，附件需重新選取。'
  return data
}
