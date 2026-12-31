import {InvalidSession, type User} from '../../shared/workspace'

export async function session(): Promise<User | null> {
  const response = await fetch('/api/session', {signal: AbortSignal.timeout(10000)})
  if (response.status === 401) return null
  if (response.status === 403) throw new InvalidSession()
  if (!response.ok) throw Error('無法取得身分，請確認連線與服務設定')
  const user = await response.json().catch(() => null)
  if (!user || typeof user.local !== 'boolean' || typeof user.name !== 'string' ||
      typeof user.owner !== 'string' || !user.owner.trim() ||
      typeof user.context !== 'string' || !user.context.trim() ||
      !Array.isArray(user.permissions) || !user.permissions.every((p: unknown) => typeof p === 'string'))
    throw new InvalidSession('身分資料格式錯誤')
  return user
}
