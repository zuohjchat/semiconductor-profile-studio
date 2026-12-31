import type {
  BranchNode,
  GroupNode,
  ProfileDocument,
  ProfileNode,
  ProvenanceSource,
  TrenchNode,
} from '../document/types'
import {
  applyAlignment,
  applyAutoTidy,
  applyBooleanOp,
  applyZOrder,
  convertNodeToPath,
  deepClone,
  getActiveArtboard,
  getNodeBounds,
  isDescendantOf,
  mirrorNodeX,
  nextUid,
  shiftNode,
  validateNodeGeometry,
} from './operations'
import type { CommandResult, DispatchOptions, SemanticCommand } from './types'

export { deepClone, getActiveArtboard, getNodeBounds, nextUid }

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
    const idMap = new Map<string, string>()
    if (src) {
      for (const nid of src.nodeIds) {
        const orig = doc.nodes[nid]
        if (orig) idMap.set(nid, nextUid(orig.type.slice(0, 2)))
      }
      for (const nid of src.nodeIds) {
        const orig = doc.nodes[nid]
        if (!orig) continue
        const copy = deepClone(orig)
        copy.id = idMap.get(nid)!
        if (copy.parentId && idMap.has(copy.parentId)) copy.parentId = idMap.get(copy.parentId)!
        if (copy.type === 'group') copy.childIds = copy.childIds.map((c) => idMap.get(c) ?? c)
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
      calibration: src?.calibration ? deepClone(src.calibration) : undefined,
      referenceImage: src?.referenceImage ? deepClone(src.referenceImage) : undefined,
      nodeIds: newIds,
    })
    doc.activeArtboardId = newAbId
    return { ok: true, createdIds: [newAbId] }
  }
  if (cmd.type === 'doc.rename_artboard') {
    const target = doc.artboards.find((a) => a.id === cmd.artboardId)
    if (!target) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定畫板' }
    if (cmd.name.trim()) target.name = cmd.name.trim()
    if (cmd.subtitle !== undefined) target.subtitle = cmd.subtitle
    return { ok: true, affectedIds: [target.id] }
  }
  if (cmd.type === 'doc.delete_artboard') {
    if (doc.artboards.length <= 1) return { ok: false, code: 'INVALID_COMMAND', reason: '至少需保留一個畫板，無法刪除最後畫板' }
    const idx = doc.artboards.findIndex((a) => a.id === cmd.artboardId)
    if (idx < 0) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定畫板' }
    const removed = doc.artboards[idx]
    for (const nid of removed.nodeIds) delete doc.nodes[nid]
    doc.artboards.splice(idx, 1)
    if (doc.activeArtboardId === removed.id) doc.activeArtboardId = doc.artboards[Math.max(0, idx - 1)].id
    return { ok: true, affectedIds: [removed.id] }
  }
  if (cmd.type === 'doc.auto_tidy') return applyAutoTidy(doc, cmd.artboardId)
  if (cmd.type === 'artboard.set_reference') {
    const target = getActiveArtboard(doc, cmd.artboardId)
    target.referenceImage = cmd.reference ? deepClone(cmd.reference) : null
    return { ok: true, affectedIds: [target.id] }
  }
  if (cmd.type === 'artboard.update_reference') {
    const target = getActiveArtboard(doc, cmd.artboardId)
    if (!target.referenceImage) return { ok: false, code: 'NOT_FOUND', reason: '目前畫板沒有參考底圖' }
    target.referenceImage = { ...target.referenceImage, ...cmd.patch }
    return { ok: true, affectedIds: [target.id] }
  }
  if (cmd.type === 'artboard.calibrate_scale') {
    const target = getActiveArtboard(doc, cmd.artboardId)
    if (!Number.isFinite(cmd.pxPerUm) || cmd.pxPerUm <= 0) {
      return { ok: false, code: 'INVALID_NUMERIC', reason: '校正比例必須為正有限數值' }
    }
    target.calibration = { pxPerUm: Number(cmd.pxPerUm.toFixed(4)), unit: cmd.unit }
    target.scaleMode = cmd.scaleMode
    return { ok: true, affectedIds: [target.id] }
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
      if (n.type === 'group') n.childIds.forEach((cid) => { if (doc.nodes[cid]) doc.nodes[cid].parentId = null })
      if (n.parentId && doc.nodes[n.parentId]?.type === 'group') {
        const p = doc.nodes[n.parentId] as GroupNode
        p.childIds = p.childIds.filter((c) => c !== id)
      }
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
    doc.nodes[gid] = {
      id: gid, type: 'group', name: cmd.name ?? `元件群組 (${validIds.length})`,
      childIds: validIds, visible: true, locked: false, provenance: { source: provenance },
    }
    validIds.forEach((cid) => { doc.nodes[cid].parentId = gid })
    ab.nodeIds.push(gid)
    return { ok: true, createdIds: [gid] }
  }
  if (cmd.type === 'node.create_group') {
    const gid = nextUid('grp')
    doc.nodes[gid] = {
      id: gid, type: 'group', name: cmd.name ?? '空白群組資料夾',
      childIds: [], collapsed: false, visible: true, locked: false, provenance: { source: provenance },
    }
    getActiveArtboard(doc, cmd.artboardId).nodeIds.push(gid)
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
  if (cmd.type === 'node.set_parent') {
    const node = doc.nodes[cmd.id]
    if (!node) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定節點' }
    if (cmd.parentId === cmd.id) return { ok: false, code: 'INVALID_COMMAND', reason: '節點不可將自己設為群組父層' }
    if (cmd.parentId) {
      const targetGrp = doc.nodes[cmd.parentId]
      if (!targetGrp || targetGrp.type !== 'group') return { ok: false, code: 'INVALID_COMMAND', reason: '目標父層必須為群組資料夾' }
      if (isDescendantOf(doc, cmd.parentId, cmd.id)) return { ok: false, code: 'INVALID_COMMAND', reason: '偵測到循環群組嵌套，已攔截' }
    }
    if (node.parentId && doc.nodes[node.parentId]?.type === 'group') {
      const oldG = doc.nodes[node.parentId] as GroupNode
      oldG.childIds = oldG.childIds.filter((c) => c !== cmd.id)
    }
    node.parentId = cmd.parentId
    if (cmd.parentId) {
      const newG = doc.nodes[cmd.parentId] as GroupNode
      if (!newG.childIds.includes(cmd.id)) newG.childIds.push(cmd.id)
    }
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.reorder') {
    const targetAb = getActiveArtboard(doc, cmd.artboardId)
    const curIdx = targetAb.nodeIds.indexOf(cmd.id)
    if (curIdx < 0) return { ok: false, code: 'NOT_FOUND', reason: '畫板中找不到指定節點' }
    const clamped = Math.max(0, Math.min(targetAb.nodeIds.length - 1, cmd.targetIndex))
    targetAb.nodeIds.splice(curIdx, 1)
    targetAb.nodeIds.splice(clamped, 0, cmd.id)
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.z_order') return applyZOrder(getActiveArtboard(doc, cmd.artboardId), cmd.ids, cmd.direction)
  if (cmd.type === 'node.boolean') return applyBooleanOp(doc, cmd.ids, cmd.op, provenance)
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
    const next: TrenchNode = { ...cur, bottomEtch: cmd.region === 'bottom', removedFilmRegions: cmd.region === 'bottom' ? ['bottom'] : [] }
    const check = validateNodeGeometry(next)
    if (!check.ok) return check
    doc.nodes[cmd.id] = next
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.align') return applyAlignment(doc, cmd.ids, cmd.mode)
  if (cmd.type === 'component.save') {
    const valid = cmd.ids.map((id) => doc.nodes[id]).filter((n): n is ProfileNode => Boolean(n))
    if (!valid.length) return { ok: false, code: 'INVALID_COMMAND', reason: '請先選取至少一個物件再存為個人元件' }
    const boxes = valid.filter((n) => n.type !== 'group').map(getNodeBounds)
    const minX = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0
    const minY = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
    const compId = nextUid('comp')
    doc.components.push({
      id: compId,
      name: cmd.name.trim() || `我的元件 ${doc.components.length + 1}`,
      nodes: valid.map((n) => shiftNode(n, -minX, -minY)),
      bindings: [],
    })
    return { ok: true, createdIds: [compId] }
  }
  if (cmd.type === 'component.insert') {
    const comp = doc.components.find((c) => c.id === cmd.componentId)
    if (!comp) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定的個人元件' }
    const targetAb = getActiveArtboard(doc, cmd.artboardId)
    const ox = cmd.x ?? Math.round(targetAb.width * 0.35)
    const oy = cmd.y ?? Math.round(targetAb.height * 0.3)
    const idMap = new Map<string, string>()
    for (const orig of comp.nodes) idMap.set(orig.id, nextUid(orig.type.slice(0, 2)))
    const created: string[] = []
    for (const orig of comp.nodes) {
      const copy = shiftNode(orig, ox, oy)
      copy.id = idMap.get(orig.id)!
      copy.parentId = orig.parentId && idMap.has(orig.parentId) ? idMap.get(orig.parentId)! : null
      if (copy.type === 'group') copy.childIds = copy.childIds.map((c) => idMap.get(c) ?? c)
      copy.provenance = { source: provenance, note: `由個人元件「${comp.name}」插入` }
      doc.nodes[copy.id] = copy
      targetAb.nodeIds.push(copy.id)
      created.push(copy.id)
    }
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'component.delete') {
    const idx = doc.components.findIndex((c) => c.id === cmd.componentId)
    if (idx < 0) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定的個人元件' }
    doc.components.splice(idx, 1)
    return { ok: true, affectedIds: [cmd.componentId] }
  }
  return { ok: false, code: 'INVALID_COMMAND', reason: '未支援的命令類型' }
}

export class ProfileCommandBus {
  private doc: ProfileDocument
  private undoStack: ProfileDocument[] = []
  private redoStack: ProfileDocument[] = []
  private dirtyFlag = false

  constructor(initialDoc: ProfileDocument) { this.doc = deepClone(initialDoc) }
  getDocument(): ProfileDocument { return this.doc }
  isDirty(): boolean { return this.dirtyFlag }
  markSaved(): void { this.dirtyFlag = false }
  canUndo(): boolean { return this.undoStack.length > 0 }
  canRedo(): boolean { return this.redoStack.length > 0 }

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
