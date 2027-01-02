import {
  SPROFILE_SCHEMA_VERSION,
  type ProfileDocument,
  type ProfileNode,
  type StructuralBinding,
} from './types'

export interface ValidationResult {
  ok: boolean
  errors: string[]
  warnings: string[]
  document?: ProfileDocument
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function hasOnlyFiniteNumbers(obj: unknown, seen = new Set<unknown>()): boolean {
  if (typeof obj === 'number') return Number.isFinite(obj)
  if (typeof obj !== 'object' || obj === null) return true
  if (seen.has(obj)) return false
  seen.add(obj)
  const values = Array.isArray(obj) ? obj : Object.values(obj)
  return values.every((v) => hasOnlyFiniteNumbers(v, seen))
}

function hasDangerousString(obj: unknown): boolean {
  if (typeof obj === 'string') {
    const lower = obj.trim().toLowerCase()
    return lower.startsWith('javascript:') || lower.includes('<script') || lower.startsWith('data:text/html')
  }
  if (typeof obj !== 'object' || obj === null) return false
  const values = Array.isArray(obj) ? obj : Object.values(obj)
  return values.some(hasDangerousString)
}

export function hasBindingCycle(bindings: StructuralBinding[]): boolean {
  const adj = new Map<string, string[]>()
  for (const b of bindings) {
    if (b.detached) continue
    const list = adj.get(b.sourceId) ?? []
    list.push(b.targetId)
    adj.set(b.sourceId, list)
  }
  const visited = new Set<string>()
  const stack = new Set<string>()

  const dfs = (id: string): boolean => {
    if (stack.has(id)) return true
    if (visited.has(id)) return false
    visited.add(id)
    stack.add(id)
    for (const next of adj.get(id) ?? []) {
      if (dfs(next)) return true
    }
    stack.delete(id)
    return false
  }

  for (const key of adj.keys()) {
    if (dfs(key)) return true
  }
  return false
}

function parseMajorVersion(ver: string): number {
  const m = /^(\d+)\.\d+\.\d+$/.exec(ver)
  return m ? Number(m[1]) : -1
}

export function validateDocument(raw: unknown): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!isObject(raw)) return { ok: false, errors: ['檔案根節點必須為 JSON 物件'], warnings }
  if (hasDangerousString(raw)) return { ok: false, errors: ['偵測到不安全的腳本或危險 URL，已拒絕匯入'], warnings }
  if (!hasOnlyFiniteNumbers(raw)) return { ok: false, errors: ['檔案包含 NaN 或 Infinity 非法數值'], warnings }

  // Detect legacy profile-studio-demo-v1 format
  if (raw.format === 'profile-studio-demo-v1' || (Array.isArray(raw.nodes) && isObject(raw.artboard))) {
    return convertLegacyDemoV1(raw)
  }

  const ver = typeof raw.schemaVersion === 'string' ? raw.schemaVersion : ''
  const major = parseMajorVersion(ver)
  if (major < 1 || major > 1) {
    return { ok: false, errors: [`不支援的 schemaVersion: "${ver || '未指定'}"（目前僅支援 1.x）`], warnings }
  }

  if (!Array.isArray(raw.artboards) || raw.artboards.length === 0) {
    errors.push('文件必須包含至少一個畫板 (artboards)')
  }
  if (!isObject(raw.nodes)) {
    errors.push('文件缺少 nodes 字典')
  }
  if (errors.length) return { ok: false, errors, warnings }

  const doc = raw as unknown as ProfileDocument
  const idSet = new Set<string>()
  for (const [key, node] of Object.entries(doc.nodes)) {
    if (!node || node.id !== key) errors.push(`節點鍵名與 id 不一致: ${key}`)
    if (idSet.has(key)) errors.push(`重複的節點 ID: ${key}`)
    idSet.add(key)
  }
  for (const ab of doc.artboards) {
    for (const nid of ab.nodeIds) {
      if (!doc.nodes[nid]) warnings.push(`畫板 ${ab.name} 參照了不存在的節點 ${nid}`)
    }
  }
  if (Array.isArray(doc.bindings) && hasBindingCycle(doc.bindings)) {
    errors.push('依附關係表 (bindings) 存在循環引用')
  }
  if (doc.processFlow && Array.isArray(doc.processFlow.steps)) {
    const stepIds = new Set<string>()
    for (const s of doc.processFlow.steps) {
      if (!s?.id || stepIds.has(s.id)) errors.push(`製程站點 ID 重複或無效: ${s?.id ?? ''}`)
      stepIds.add(s?.id ?? '')
    }
  }

  if (errors.length) return { ok: false, errors, warnings }
  return { ok: true, errors, warnings, document: doc }
}

function convertLegacyDemoV1(raw: Record<string, unknown>): ValidationResult {
  const legacyNodes = Array.isArray(raw.nodes) ? raw.nodes : []
  const art = isObject(raw.artboard) ? raw.artboard : { w: 840, h: 520 }
  const nodes: Record<string, ProfileNode> = {}
  const nodeIds: string[] = []

  for (let i = 0; i < legacyNodes.length; i++) {
    const item = legacyNodes[i]
    if (!isObject(item) || typeof item.type !== 'string') continue
    const id = typeof item.id === 'string' && !nodes[item.id] ? item.id : `legacy_${i + 1}`
    const node = {
      ...item,
      id,
      name: typeof item.name === 'string' ? item.name : `Legacy ${item.type}`,
      visible: item.visible !== false,
      locked: Boolean(item.locked),
      provenance: { source: 'manual_trace', note: '從舊版 profile-studio-demo-v1 匯入轉換' },
    } as unknown as ProfileNode
    nodes[id] = node
    nodeIds.push(id)
  }

  const doc: ProfileDocument = {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: `doc_legacy_${Date.now().toString(36)}`,
    name: typeof raw.name === 'string' ? raw.name : 'Imported_Legacy_Profile',
    updatedAt: new Date().toISOString(),
    pubStyle: 'corporate',
    activeArtboardId: 'ab_1',
    artboards: [
      {
        id: 'ab_1',
        name: 'Baseline (Imported)',
        subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '從舊版原型檔案匯入',
        width: typeof art.w === 'number' && art.w > 100 ? art.w : 840,
        height: typeof art.h === 'number' && art.h > 100 ? art.h : 520,
        scaleMode: 'schematic',
        nodeIds,
      },
    ],
    nodes,
    bindings: [],
    components: [],
    provenance: { source: 'manual_trace', note: 'Legacy profile-studio-demo-v1 轉換' },
  }

  return {
    ok: true,
    errors: [],
    warnings: ['已將舊版 profile-studio-demo-v1 轉換為 *.sprofile v1.0.0（原檔無依附關係欄位，已留空）'],
    document: doc,
  }
}

export function serializeDocument(doc: ProfileDocument): string {
  return JSON.stringify({ ...doc, updatedAt: new Date().toISOString() }, null, 2)
}
