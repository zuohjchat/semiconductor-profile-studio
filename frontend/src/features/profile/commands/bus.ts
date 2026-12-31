import { buildConformalFilm } from '../geometry/engine'
import { buildBranchPolygon, buildTrenchPolygon, rectPolygon } from '../geometry/primitives'
import type {
  Artboard,
  BranchNode,
  FreePathNode,
  GroupNode,
  ProfileDocument,
  ProfileNode,
  ProvenanceSource,
  TrenchNode,
} from '../document/types'
import type { CommandResult, DispatchOptions, SemanticCommand } from './types'

let seq = 1
export function nextUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36).slice(-4)}_${seq++}`
}

export function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

export function getActiveArtboard(doc: ProfileDocument, artboardId?: string): Artboard {
  const id = artboardId ?? doc.activeArtboardId
  return doc.artboards.find((a) => a.id === id) ?? doc.artboards[0]
}

export function getNodeBounds(n: ProfileNode): { x: number; y: number; w: number; h: number } {
  if (n.type === 'dimension') {
    return {
      x: Math.min(n.x1, n.x2),
      y: Math.min(n.y1, n.y2) - 8,
      w: Math.max(10, Math.abs(n.x2 - n.x1)),
      h: Math.abs(n.y2 - n.y1) + 16,
    }
  }
  if (n.type === 'callout') {
    const x1 = Math.min(n.x, n.tx)
    const y1 = Math.min(n.y, n.ty - 12)
    const x2 = Math.max(n.x, n.tx + Math.max(82, n.text.length * 6.8 + 14))
    const y2 = Math.max(n.y, n.ty + 12)
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
  }
  if (n.type === 'branch') {
    const poly = buildBranchPolygon(n)
    if (poly.ok && poly.data.length) {
      const xs = poly.data.map((p) => p.x)
      const ys = poly.data.map((p) => p.y)
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
    }
    return { x: n.originX - 20, y: n.originY - 20, w: 40, h: 40 }
  }
  if (n.type === 'path') {
    if (!n.anchors.length) return { x: 0, y: 0, w: 0, h: 0 }
    const xs = n.anchors.map((a) => a.x)
    const ys = n.anchors.map((a) => a.y)
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(4, Math.max(...xs) - Math.min(...xs)), h: Math.max(4, Math.max(...ys) - Math.min(...ys)) }
  }
  if (n.type === 'group') return { x: 0, y: 0, w: 0, h: 0 }
  return { x: n.x, y: n.y, w: n.w, h: n.h }
}

function validateNodeGeometry(node: ProfileNode): CommandResult {
  if (node.type === 'trench') {
    const poly = buildTrenchPolygon(node)
    if (!poly.ok) return { ok: false, code: poly.code, reason: poly.reason, targetId: node.id }
    if (node.oxideThick > 0) {
      const film = buildConformalFilm(poly.data, node.oxideThick, {
        openTop: true,
        removeBottom: node.bottomEtch,
        targetId: node.id,
      })
      if (!film.ok) {
        return {
          ok: false,
          code: film.code,
          reason: film.reason,
          targetId: node.id,
          maxValidThickness: film.maxValidThickness,
        }
      }
    }
  }
  if (node.type === 'branch') {
    const poly = buildBranchPolygon(node)
    if (!poly.ok) return { ok: false, code: poly.code, reason: poly.reason, targetId: node.id }
  }
  return { ok: true }
}

function shiftNode(node: ProfileNode, dx: number, dy: number): ProfileNode {
  const c = deepClone(node)
  if (c.type === 'dimension') {
    c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy
  } else if (c.type === 'callout') {
    c.x += dx; c.tx += dx; c.y += dy; c.ty += dy
  } else if (c.type === 'branch') {
    c.originX += dx; c.originY += dy
  } else if (c.type === 'path') {
    c.anchors = c.anchors.map((a) => ({
      ...a,
      x: a.x + dx,
      y: a.y + dy,
      inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : a.inHandle,
      outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : a.outHandle,
    }))
  } else if (c.type !== 'group') {
    c.x += dx; c.y += dy
  }
  return c
}

function mirrorNodeX(node: ProfileNode, axisX: number): ProfileNode {
  const c = deepClone(node)
  const mx = (v: number) => 2 * axisX - v
  if (c.type === 'dimension') {
    c.x1 = mx(c.x1); c.x2 = mx(c.x2)
  } else if (c.type === 'callout') {
    c.x = mx(c.x); c.tx = mx(c.tx)
  } else if (c.type === 'branch') {
    c.originX = mx(c.originX)
    c.angleDeg = 180 - c.angleDeg
  } else if (c.type === 'path') {
    c.anchors = c.anchors.map((a) => ({
      ...a,
      x: mx(a.x),
      inHandle: a.inHandle ? { x: mx(a.inHandle.x), y: a.inHandle.y } : a.inHandle,
      outHandle: a.outHandle ? { x: mx(a.outHandle.x), y: a.outHandle.y } : a.outHandle,
    }))
  } else if (c.type !== 'group') {
    c.x = mx(c.x + c.w)
  }
  return c
}

function convertNodeToPath(node: ProfileNode): FreePathNode | null {
  let pts: { x: number; y: number }[] = []
  let mat = 'n_drift'
  if (node.type === 'trench') {
    const res = buildTrenchPolygon(node, 4)
    if (!res.ok) return null
    pts = res.data
    mat = node.oxideThick > 0 ? node.oxideMat : node.fillMat
  } else if (node.type === 'branch') {
    const res = buildBranchPolygon(node)
    if (!res.ok) return null
    pts = res.data
    mat = node.fillMat
  } else if (node.type === 'layer' || node.type === 'implant') {
    pts = rectPolygon(node.x, node.y, node.w, node.h)
    mat = node.mat
  } else {
    return null
  }
  return {
    id: node.id,
    type: 'path',
    name: `${node.name} (Path)`,
    parentId: node.parentId,
    visible: node.visible,
    locked: node.locked,
    roleTag: node.roleTag,
    provenance: { source: 'user_specified', note: `由 ${node.type} 轉為自由路徑` },
    anchors: pts.map((p) => ({ x: p.x, y: p.y })),
    closed: true,
    mat,
    convertedFrom: { type: node.type, params: deepClone(node) as unknown as Record<string, unknown> },
  }
}

function applyAlignment(doc: ProfileDocument, ids: string[], mode: 'left' | 'centerX' | 'top' | 'distributeH'): CommandResult {
  const nodes = ids.map((id) => doc.nodes[id]).filter((n): n is ProfileNode => Boolean(n && !n.locked && n.type !== 'group'))
  if (nodes.length < 2) return { ok: true, affectedIds: [] }
  const boxes = nodes.map((n) => ({ n, b: getNodeBounds(n) }))

  if (mode === 'left') {
    const minX = Math.min(...boxes.map((x) => x.b.x))
    boxes.forEach(({ n, b }) => { doc.nodes[n.id] = shiftNode(n, minX - b.x, 0) })
  } else if (mode === 'centerX') {
    const avg = boxes.reduce((s, x) => s + x.b.x + x.b.w / 2, 0) / boxes.length
    boxes.forEach(({ n, b }) => { doc.nodes[n.id] = shiftNode(n, Math.round(avg - (b.x + b.w / 2)), 0) })
  } else if (mode === 'top') {
    const minY = Math.min(...boxes.map((x) => x.b.y))
    boxes.forEach(({ n, b }) => { doc.nodes[n.id] = shiftNode(n, 0, minY - b.y) })
  } else if (mode === 'distributeH' && boxes.length >= 3) {
    const sorted = [...boxes].sort((a, b) => a.b.x - b.b.x)
    const first = sorted[0].b.x
    const last = sorted[sorted.length - 1].b.x
    const step = (last - first) / (sorted.length - 1)
    sorted.forEach(({ n, b }, i) => { doc.nodes[n.id] = shiftNode(n, Math.round(first + i * step - b.x), 0) })
  }
  return { ok: true, affectedIds: nodes.map((n) => n.id) }
}

function applySingleCommand(doc: ProfileDocument, cmd: SemanticCommand, provenance: ProvenanceSource): CommandResult {
  const ab = getActiveArtboard(doc)
  if (cmd.type === 'doc.rename') {
    doc.name = cmd.name.trim() || doc.name
    return { ok: true }
  }
  if (cmd.type === 'doc.set_scale_mode') {
    getActiveArtboard(doc, cmd.artboardId).scaleMode = cmd.scaleMode
    return { ok: true }
  }
  if (cmd.type === 'style.set_publication') {
    doc.pubStyle = cmd.preset
    return { ok: true }
  }
  if (cmd.type === 'doc.create_artboard') {
    const src = cmd.copyFromId ? doc.artboards.find((a) => a.id === cmd.copyFromId) : null
    const newAbId = nextUid('ab')
    const newIds: string[] = []
    if (src) {
      for (const nid of src.nodeIds) {
        const orig = doc.nodes[nid]
        if (!orig) continue
        const copy = deepClone(orig)
        copy.id = nextUid(orig.type.slice(0, 2))
        doc.nodes[copy.id] = copy
        newIds.push(copy.id)
      }
    }
    doc.artboards.push({
      id: newAbId,
      name: cmd.name,
      subtitle: src?.subtitle ?? '',
      width: src?.width ?? 840,
      height: src?.height ?? 520,
      scaleMode: cmd.scaleMode ?? src?.scaleMode ?? 'schematic',
      nodeIds: newIds,
    })
    doc.activeArtboardId = newAbId
    return { ok: true, createdIds: [newAbId] }
  }
  if (cmd.type === 'node.add') {
    const node: ProfileNode = {
      ...deepClone(cmd.node),
      provenance: cmd.node.provenance ?? { source: provenance, updatedAt: new Date().toISOString() },
    }
    const check = validateNodeGeometry(node)
    if (!check.ok) return check
    doc.nodes[node.id] = node
    getActiveArtboard(doc, cmd.artboardId).nodeIds.push(node.id)
    return { ok: true, createdIds: [node.id] }
  }
  if (cmd.type === 'node.update') {
    const cur = doc.nodes[cmd.id]
    if (!cur) return { ok: false, code: 'NOT_FOUND', reason: `找不到節點 ${cmd.id}`, targetId: cmd.id }
    if (cur.locked && cmd.patch.locked === undefined) {
      return { ok: false, code: 'LOCKED', reason: `節點「${cur.name}」已鎖定`, targetId: cmd.id }
    }
    if (provenance === 'ai_candidate' && (cur.provenance?.source === 'user_specified' || cur.provenance?.source === 'approved')) {
      return { ok: false, code: 'PROVENANCE_PROTECTED', reason: 'AI 不可靜默覆蓋人工確認或核准的節點', targetId: cmd.id }
    }
    const next = { ...cur, ...cmd.patch } as ProfileNode
    const check = validateNodeGeometry(next)
    if (!check.ok) return check
    doc.nodes[cmd.id] = next
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.delete') {
    const deleted: string[] = []
    for (const id of cmd.ids) {
      const n = doc.nodes[id]
      if (!n || n.locked) continue
      delete doc.nodes[id]
      ab.nodeIds = ab.nodeIds.filter((x) => x !== id)
      deleted.push(id)
    }
    return { ok: true, affectedIds: deleted }
  }
  if (cmd.type === 'node.duplicate') {
    const dx = cmd.offsetX ?? 24
    const dy = cmd.offsetY ?? 18
    const created: string[] = []
    for (const id of cmd.ids) {
      const orig = doc.nodes[id]
      if (!orig) continue
      const copy = shiftNode(orig, dx, dy)
      copy.id = nextUid(orig.type.slice(0, 2))
      copy.name = `${orig.name} 複製`
      doc.nodes[copy.id] = copy
      ab.nodeIds.push(copy.id)
      created.push(copy.id)
    }
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'node.array_horizontal') {
    const count = Math.max(1, Math.min(20, Math.round(cmd.count)))
    const created: string[] = []
    for (let i = 1; i <= count; i++) {
      for (const id of cmd.ids) {
        const orig = doc.nodes[id]
        if (!orig) continue
        const copy = shiftNode(orig, cmd.pitch * i, 0)
        copy.id = nextUid(orig.type.slice(0, 2))
        copy.roleTag = `Array #${i + 1}`
        doc.nodes[copy.id] = copy
        ab.nodeIds.push(copy.id)
        created.push(copy.id)
      }
    }
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'node.mirror_horizontal') {
    const axis = cmd.axisX ?? ab.width / 2
    const created: string[] = []
    for (const id of cmd.ids) {
      const orig = doc.nodes[id]
      if (!orig) continue
      const mirrored = mirrorNodeX(orig, axis)
      mirrored.id = nextUid(orig.type.slice(0, 2))
      mirrored.roleTag = 'Mirrored'
      doc.nodes[mirrored.id] = mirrored
      ab.nodeIds.push(mirrored.id)
      created.push(mirrored.id)
    }
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'node.group') {
    const validIds = cmd.ids.filter((id) => Boolean(doc.nodes[id]))
    if (validIds.length < 2) return { ok: false, code: 'INVALID_COMMAND', reason: '建立群組至少需要選取 2 個物件' }
    const gid = nextUid('grp')
    const grp: GroupNode = {
      id: gid,
      type: 'group',
      name: cmd.name ?? `元件群組 (${validIds.length})`,
      childIds: validIds,
      visible: true,
      locked: false,
      provenance: { source: provenance },
    }
    doc.nodes[gid] = grp
    validIds.forEach((cid) => { doc.nodes[cid].parentId = gid })
    ab.nodeIds.push(gid)
    return { ok: true, createdIds: [gid] }
  }
  if (cmd.type === 'node.ungroup') {
    const grp = doc.nodes[cmd.groupId]
    if (!grp || grp.type !== 'group') return { ok: false, code: 'NOT_FOUND', reason: '找不到指定群組' }
    grp.childIds.forEach((cid) => { if (doc.nodes[cid]) doc.nodes[cid].parentId = null })
    delete doc.nodes[cmd.groupId]
    ab.nodeIds = ab.nodeIds.filter((x) => x !== cmd.groupId)
    return { ok: true, affectedIds: grp.childIds }
  }
  if (cmd.type === 'node.convert_to_path') {
    const cur = doc.nodes[cmd.id]
    if (!cur) return { ok: false, code: 'NOT_FOUND', reason: '找不到節點' }
    const converted = convertNodeToPath(cur)
    if (!converted) return { ok: false, code: 'INVALID_COMMAND', reason: '此類型節點無法轉為自由路徑' }
    doc.nodes[cmd.id] = converted
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'trench.remove_film_region') {
    const cur = doc.nodes[cmd.id]
    if (!cur || cur.type !== 'trench') return { ok: false, code: 'NOT_FOUND', reason: '找不到指定溝槽' }
    const next: TrenchNode = {
      ...cur,
      bottomEtch: cmd.region === 'bottom',
      removedFilmRegions: cmd.region === 'bottom' ? ['bottom'] : [],
    }
    const check = validateNodeGeometry(next)
    if (!check.ok) return check
    doc.nodes[cmd.id] = next
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.align') {
    return applyAlignment(doc, cmd.ids, cmd.mode)
  }
  return { ok: false, code: 'INVALID_COMMAND', reason: '未支援的命令類型' }
}

export class ProfileCommandBus {
  private doc: ProfileDocument
  private undoStack: ProfileDocument[] = []
  private redoStack: ProfileDocument[] = []
  private dirtyFlag = false

  constructor(initialDoc: ProfileDocument) {
    this.doc = deepClone(initialDoc)
  }

  getDocument(): ProfileDocument {
    return this.doc
  }

  isDirty(): boolean {
    return this.dirtyFlag
  }

  markSaved(): void {
    this.dirtyFlag = false
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  canRedo(): boolean {
    return this.redoStack.length > 0
  }

  replaceDocument(nextDoc: ProfileDocument, dirty = false): void {
    this.doc = deepClone(nextDoc)
    this.undoStack = []
    this.redoStack = []
    this.dirtyFlag = dirty
  }

  dispatch(cmd: SemanticCommand, opts: DispatchOptions = {}): CommandResult {
    return this.dispatchBatch([cmd], opts)
  }

  dispatchBatch(cmds: SemanticCommand[], opts: DispatchOptions = {}): CommandResult {
    const snapshot = deepClone(this.doc)
    const working = deepClone(this.doc)
    const provenance = opts.provenance ?? 'user_specified'
    const createdIds: string[] = []
    const affectedIds: string[] = []

    for (const cmd of cmds) {
      const res = applySingleCommand(working, cmd, provenance)
      if (!res.ok) return res
      if (res.createdIds) createdIds.push(...res.createdIds)
      if (res.affectedIds) affectedIds.push(...res.affectedIds)
    }

    if (!opts.skipHistory) {
      this.undoStack.push(snapshot)
      if (this.undoStack.length > 60) this.undoStack.shift()
      this.redoStack = []
    }
    this.doc = working
    this.doc.updatedAt = new Date().toISOString()
    this.dirtyFlag = true
    return { ok: true, createdIds, affectedIds }
  }

  undo(): boolean {
    const prev = this.undoStack.pop()
    if (!prev) return false
    this.redoStack.push(deepClone(this.doc))
    this.doc = prev
    this.dirtyFlag = true
    return true
  }

  redo(): boolean {
    const next = this.redoStack.pop()
    if (!next) return false
    this.undoStack.push(deepClone(this.doc))
    this.doc = next
    this.dirtyFlag = true
    return true
  }
}

export type { BranchNode }
