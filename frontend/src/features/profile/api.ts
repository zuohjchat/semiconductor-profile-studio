import { requestScope } from '../../shared/workspace'
import type { ProfileDocument } from './document/types'

export interface ProjectSummary {
  id: string
  name: string
  description: string
  techTag: string
  drawingCount: number
  createdAt: string
  updatedAt: string
}

export interface DrawingSummary {
  id: string
  projectId: string
  projectName: string
  techTag: string
  name: string
  currentRevNum: number
  workingEtag: string
  thumbnailSvg: string
  nodeCount: number
  artboardCount: number
  createdAt: string
  updatedAt: string
}

export interface DrawingRecord extends DrawingSummary {
  document: ProfileDocument
}

export interface RevisionSummary {
  id: string
  drawingId: string
  revNum: number
  note: string
  thumbnailSvg: string
  createdAt: string
}

export interface RevisionRecord extends RevisionSummary {
  document: ProfileDocument
}

export class VersionConflictError extends Error {
  current: DrawingRecord
  constructor(detail: string, current: DrawingRecord) {
    super(detail)
    this.name = 'VersionConflictError'
    this.current = current
  }
}

async function callJson<T>(url: string, options: { method?: string; body?: unknown; write?: boolean } = {}): Promise<T> {
  const scope = requestScope(Boolean(options.write))
  const headers: Record<string, string> = { ...scope.headers }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: scope.signal,
  })
  scope.checkAccess(res)
  const data = await res.json().catch(() => ({}))
  if (res.status === 409 && data?.code === 'VERSION_CONFLICT' && data?.current) {
    throw new VersionConflictError(data.detail || '偵測到版本衝突', data.current as DrawingRecord)
  }
  if (!res.ok) {
    throw new Error(data?.detail || `伺服器請求失敗 (${res.status})`)
  }
  return data as T
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const res = await callJson<{ items: ProjectSummary[] }>('/api/profile/projects')
  return res.items
}

export async function createProject(name: string, techTag = '', description = ''): Promise<ProjectSummary> {
  return callJson<ProjectSummary>('/api/profile/projects', {
    method: 'POST',
    write: true,
    body: { name, techTag, description },
  })
}

export async function deleteProject(projectId: string): Promise<void> {
  await callJson(`/api/profile/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE', write: true })
}

export async function listDrawings(projectId?: string, q = ''): Promise<DrawingSummary[]> {
  const params = new URLSearchParams()
  if (projectId) params.set('project_id', projectId)
  if (q.trim()) params.set('q', q.trim())
  const qs = params.toString()
  const res = await callJson<{ items: DrawingSummary[] }>(`/api/profile/drawings${qs ? `?${qs}` : ''}`)
  return res.items
}

export async function getDrawing(drawingId: string): Promise<DrawingRecord> {
  return callJson<DrawingRecord>(`/api/profile/drawings/${encodeURIComponent(drawingId)}`)
}

export async function createDrawing(payload: {
  projectId: string
  name: string
  document: ProfileDocument
  thumbnailSvg?: string
  note?: string
}): Promise<DrawingRecord> {
  return callJson<DrawingRecord>('/api/profile/drawings', { method: 'POST', write: true, body: payload })
}

export async function saveDrawingWorking(
  drawingId: string,
  payload: { expectedEtag: string; name?: string; document: ProfileDocument; thumbnailSvg?: string },
): Promise<DrawingRecord> {
  return callJson<DrawingRecord>(`/api/profile/drawings/${encodeURIComponent(drawingId)}`, {
    method: 'PUT',
    write: true,
    body: payload,
  })
}

export async function deleteDrawing(drawingId: string): Promise<void> {
  await callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}`, { method: 'DELETE', write: true })
}

export async function listRevisions(drawingId: string): Promise<RevisionSummary[]> {
  const res = await callJson<{ items: RevisionSummary[] }>(`/api/profile/drawings/${encodeURIComponent(drawingId)}/revisions`)
  return res.items
}

export async function getRevision(drawingId: string, revNum: number): Promise<RevisionRecord> {
  return callJson<RevisionRecord>(`/api/profile/drawings/${encodeURIComponent(drawingId)}/revisions/${revNum}`)
}

export async function createRevision(
  drawingId: string,
  payload: { expectedEtag: string; document: ProfileDocument; note?: string; thumbnailSvg?: string; requestId?: string },
): Promise<{ revision: RevisionSummary; drawing: DrawingRecord }> {
  return callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}/revisions`, {
    method: 'POST',
    write: true,
    body: payload,
  })
}

export async function restoreRevision(
  drawingId: string,
  revNum: number,
  payload: { expectedEtag: string; note?: string; requestId?: string },
): Promise<{ revision: RevisionSummary; drawing: DrawingRecord }> {
  return callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}/revisions/${revNum}/restore`, {
    method: 'POST',
    write: true,
    body: payload,
  })
}
