import {onUnmounted, shallowRef, type Component} from 'vue'

export class InvalidSession extends Error {}
export type User = {owner: string; context: string; local: boolean; name: string; permissions: string[]}
export type Page = {
  path: string
  title: string
  component: Component
  permission?: string
  group?: string
  subtitle?: string
  width?: 'default' | 'full' | 'canvas'
}
export type Product = {
  name: string
  layout: 'top' | 'side'
  theme: string
  pages: Page[]
  subtitle?: string
}
export const identity = shallowRef<User>()
export const sessionNotice = shallowRef('')
export const offline = shallowRef(false)
export const revision = shallowRef(0)
export const can = (permission?: string) => !!identity.value && (!permission || identity.value.permissions.includes(permission))

const checks = new Set<() => boolean>()
let controller = new AbortController()

export function protect(check: () => boolean) {
  checks.add(check)
  onUnmounted(() => checks.delete(check))
}
export const dirty = () => Array.from(checks).some(check => check())

export function scope(user: User) {
  return JSON.stringify([user.local, user.owner, [...new Set(user.permissions)].sort()])
}

export function resetWorkspace(user?: User) {
  controller.abort()
  controller = new AbortController()
  revision.value++
  identity.value = user
  sessionNotice.value = ''
  offline.value = false
}

export function requestScope(write = false, aiSignal?: AbortSignal) {
  const user = identity.value
  if (!user || (write && offline.value)) throw Error('請先重新確認登入狀態')
  const signal = controller.signal
  return {
    signal: AbortSignal.any(aiSignal ? [signal, aiSignal, AbortSignal.timeout(60000)] : [signal, AbortSignal.timeout(15000)]),
    headers: {'X-Foundry-Context': user.context},
    checkAccess(response: Response) {
      signal.throwIfAborted()
      if (response.status === 401 || response.status === 403) {
        window.dispatchEvent(new Event(response.status === 401 ? 'expired' : 'forbidden'))
        throw Error('登入或權限已變更')
      }
    }
  }
}
