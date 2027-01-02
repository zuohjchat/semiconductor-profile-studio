import { requestScope } from '../../shared/workspace'
import type { SemanticCommand } from './commands/types'
import type { ProfileDocument, ProfileNode, StructuralBinding } from './document/types'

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

export async function callJson<T>(url: string, options: { method?: string; body?: unknown; write?: boolean; aiSignal?: AbortSignal } = {}): Promise<T> {
  const scope = requestScope(Boolean(options.write), options.aiSignal)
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
    if (res.status === 413) throw new Error(data?.detail || '請求超過伺服器容量，請保留本機 .sprofile 並確認部署上限')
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

export interface TemplateSummary {
  id: string
  scope: 'personal' | 'site'
  name: string
  description: string
  techTag: string
  category: string
  thumbnailSvg: string
  nodeCount: number
  artboardCount: number
  createdAt: string
  updatedAt: string
}

export interface PublishPreviewResult {
  sanitizedDocument: ProfileDocument
  removedItems: string[]
  reviewWarnings: Array<{ location: string; reason: string; excerpt: string }>
  previewHash: string
  summary: { artboardCount: number; nodeCount: number; removedCount: number; warningCount: number }
}

export interface ModuleVersionItem {
  id: string
  verNum: number
  note: string
  paramsSchema: Record<string, { type?: string; min?: number; max?: number; unit?: string }>
  defaults: Record<string, number | string | boolean>
  nodes: ProfileNode[]
  bindings: StructuralBinding[]
  thumbnailSvg: string
  createdAt: string
}

export interface ProcessModuleItem {
  id: string
  scope: 'personal' | 'site'
  name: string
  description: string
  techTag: string
  status: 'active' | 'delisted'
  latestVerNum: number
  createdAt: string
  updatedAt: string
  versions: ModuleVersionItem[]
}

export interface UpgradeImpactItem {
  instanceId: string
  nodeIds: string[]
  nodeNames: string[]
  fromVersion: number
  toVersion: number
  changes: Array<{ paramKey: string; kind: string; oldValue: unknown; newValue: unknown; effectiveValue: unknown }>
  preservedOverrides: Record<string, number | string | boolean>
  conflicts: Array<{ paramKey: string; code: string; reason: string; overrideValue: unknown }>
  canApply: boolean
}

export interface UpgradePreviewResult {
  moduleId: string
  targetVersion: number
  newDefaults: Record<string, number | string | boolean>
  hasConflicts: boolean
  canApplyAll: boolean
  impacts: UpgradeImpactItem[]
}

export interface FlowDraft {
  rows: Array<{ station: string; operation: string; text: string; sheet: string; cells: string; value?: number; unit?: string }>
  groups: Array<'epi' | 'poly' | 'gate' | 'reference'>
  widthUm?: number
  openingX?: number
  etchStop?: string
  pin?: { id: string; version: number }
  suppliedBy?: 'operator' | 'agent'
}

export interface CandidateSummary {
  id: string
  drawingId: string
  baseEtag: string
  status: 'pending' | 'applied' | 'discarded'
  summary: { commandCount: number; createdIds: string[]; affectedIds: string[]; flow?: FlowDraft }
  createdAt: string
}

export interface CandidateDetail extends CandidateSummary {
  document: ProfileDocument
  commands?: SemanticCommand[]
}

export async function listTemplates(scope: 'all' | 'personal' | 'site' = 'all', q = ''): Promise<TemplateSummary[]> {
  const p = new URLSearchParams({ scope })
  if (q.trim()) p.set('q', q.trim())
  const res = await callJson<{ items: TemplateSummary[] }>(`/api/profile/templates?${p.toString()}`)
  return res.items
}

export async function previewPublicPublish(payload: {
  drawingId?: string
  document?: ProfileDocument
  artboardIds?: string[]
  publicName?: string
}): Promise<PublishPreviewResult> {
  return callJson('/api/profile/templates/publish-preview', { method: 'POST', write: true, body: payload })
}

export async function createTemplate(payload: {
  scope: 'personal' | 'site'
  name: string
  description?: string
  techTag?: string
  drawingId?: string
  document?: ProfileDocument
  artboardIds?: string[]
  thumbnailSvg?: string
  expectedPreviewHash?: string
}): Promise<TemplateSummary> {
  return callJson('/api/profile/templates', { method: 'POST', write: true, body: payload })
}

export async function cloneTemplate(templateId: string, name?: string): Promise<{ templateId: string; document: ProfileDocument; name: string }> {
  return callJson(`/api/profile/templates/${encodeURIComponent(templateId)}/clone`, {
    method: 'POST',
    write: true,
    body: { name },
  })
}

export async function deleteTemplate(templateId: string): Promise<void> {
  await callJson(`/api/profile/templates/${encodeURIComponent(templateId)}`, { method: 'DELETE', write: true })
}

export async function listModules(q = ''): Promise<ProcessModuleItem[]> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
  const res = await callJson<{ items: ProcessModuleItem[] }>(`/api/profile/modules${qs}`)
  return res.items
}

export async function createModule(payload: {
  name: string
  scope?: 'personal' | 'site'
  description?: string
  techTag?: string
  note?: string
  paramsSchema?: Record<string, unknown>
  defaults?: Record<string, unknown>
  nodes: ProfileNode[]
  bindings?: StructuralBinding[]
}): Promise<ProcessModuleItem> {
  return callJson('/api/profile/modules', { method: 'POST', write: true, body: payload })
}

export async function previewModuleUpgrade(
  moduleId: string,
  payload: { targetVerNum: number; document: ProfileDocument; instanceId?: string },
): Promise<UpgradePreviewResult> {
  return callJson(`/api/profile/modules/${encodeURIComponent(moduleId)}/upgrade-preview`, {
    method: 'POST',
    body: payload,
  })
}

export async function listCandidates(drawingId: string): Promise<CandidateSummary[]> {
  const res = await callJson<{ items: CandidateSummary[] }>(`/api/profile/drawings/${encodeURIComponent(drawingId)}/candidates`)
  return res.items
}

export async function getCandidate(drawingId: string, candidateId: string): Promise<CandidateDetail> {
  return callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}/candidates/${encodeURIComponent(candidateId)}`)
}

export function submitFlow(drawingId: string, baseEtag: string, flow: FlowDraft) {
  return callJson<CandidateDetail>(`/api/profile/drawings/${encodeURIComponent(drawingId)}/flow`, {
    method: 'POST', write: true, body: { baseEtag, flow },
  })
}

export async function submitCandidateCommands(
  drawingId: string,
  payload: { baseEtag: string; commands: SemanticCommand[]; requestId?: string },
): Promise<CandidateDetail> {
  return callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}/commands`, {
    method: 'POST',
    write: true,
    body: payload,
  })
}

export async function applyCandidateOnServer(
  drawingId: string, candidateId: string, expectedEtag: string,
): Promise<{ drawing: DrawingRecord; candidateId: string; status: 'applied' }> {
  return callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}/candidates/${encodeURIComponent(candidateId)}/apply`, {
    method: 'POST',
    write: true,
    body: { expectedEtag },
  })
}

export async function discardCandidateOnServer(drawingId: string, candidateId: string): Promise<void> {
  await callJson(`/api/profile/drawings/${encodeURIComponent(drawingId)}/candidates/${encodeURIComponent(candidateId)}`, {
    method: 'DELETE',
    write: true,
  })
}

export async function exportPptxBlob(
  document: ProfileDocument,
  artboardIds?: string[],
): Promise<{ blob: Blob; meta: { slideCount: number; shapeCount: number; limitations: string[] } }> {
  const scope = requestScope(false)
  const res = await fetch('/api/profile/export/pptx', {
    method: 'POST',
    headers: { ...scope.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ document, artboardIds }, (key, value) =>
      key === 'referenceImage' ? undefined : value),
    signal: scope.signal,
  })
  scope.checkAccess(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.detail || `PPTX 匯出失敗 (${res.status})`)
  }
  const rawMeta = res.headers.get('X-Profile-Export-Meta')
  const meta = rawMeta ? JSON.parse(rawMeta) : { slideCount: 1, shapeCount: 0, limitations: [] }
  const blob = await res.blob()
  scope.signal.throwIfAborted()
  return { blob, meta }
}

export async function exportComparisonPptxBlob(payload: {
  docName: string
  pubStyle: string
  artboardWidth: number
  artboardHeight: number
  calibrated: boolean
  report: import('./comparison/types').ComparisonReport
}): Promise<{ blob: Blob; meta: { slideCount: number; shapeCount: number; editableDrawingML?: boolean } }> {
  const scope = requestScope(false)
  const res = await fetch('/api/profile/export/comparison-pptx', {
    method: 'POST',
    headers: { ...scope.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload, (key, value) =>
      key === 'referenceImage' ? undefined : value),
    signal: scope.signal,
  })
  scope.checkAccess(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.detail || `比較簡報 PPTX 匯出失敗 (${res.status})`)
  }
  const rawMeta = res.headers.get('X-Profile-Export-Meta')
  const meta = rawMeta ? JSON.parse(rawMeta) : { slideCount: 2, shapeCount: 0, editableDrawingML: true }
  const blob = await res.blob()
  scope.signal.throwIfAborted()
  return { blob, meta }
}

export interface ParsedFlowTableResponse {
  sheet: string
  availableSheets: string[]
  headers: string[]
  columnMap: Record<string, number>
  rows: import('./process/engine').ReimportStepInput[]
  issues: Array<{ row: number; sheet: string; severity: string; reason: string }>
  summary: { totalParsed: number; issueCount: number; duplicateNameCount: number }
}

export async function parseFlowTable(payload: {
  filename: string
  contentBase64: string
  sheet?: string
  columnMap?: Record<string, number>
}): Promise<ParsedFlowTableResponse> {
  return callJson<ParsedFlowTableResponse>('/api/profile/flow-table/parse', {
    method: 'POST',
    body: payload,
    write: false,
  })
}
