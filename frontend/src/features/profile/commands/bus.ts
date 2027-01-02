import { applyReference } from './reference'
import type { BranchNode, GroupNode, ProfileDocument, ProfileNode, ProvenanceSource, TrenchNode } from '../document/types'
import { applyComponentCommand } from './componentHandlers'
import { cloneSubgraph, expandWithGroupDescendants } from './cloneHelper'
import { checkAiCommandGuard } from './provenanceGuard'
import { aiRestriction, validateAiResult } from './aiSafety'
import { applyWave2Command } from './wave2Handlers'
import { applyDimensionCommand, assignUniqueNumbersToClonedDimensions, refreshDimensionNodeLabel } from './dimensionHandlers'
import { applyFlowCommand } from '../process/flowHandlers'
import {
  checkLiveFlowEditGuard,
  isMultiIdGeneratorCommand,
  persistCanvasEditsToTarget,
  projectFlowActiveStepOnDoc,
  recordExecutedStepCommand,
  type LiveStepTarget,
} from '../process/stepBridge'
import { detachDimensionsForRemovedTargets, detachParametricDimensionsOnConvert, syncDimensionsForNodes } from '../annotations/specDimensions'
import { applyAlignment, applyAutoTidy, applyBooleanOp, applyZOrder, convertNodeToPath, deepClone, getActiveArtboard, getNodeBounds, isDescendantOf, mirrorNodeX, nextUid, shiftNode, validateNodeGeometry, withReplayIds } from './operations'
import type { CommandResult, DispatchOptions, SemanticCommand } from './types'

export { deepClone, getActiveArtboard, getNodeBounds, nextUid }

function applySingleCommand(doc: ProfileDocument, cmd: SemanticCommand, provenance: ProvenanceSource): CommandResult {
  const guardErr = checkAiCommandGuard(doc, cmd, provenance)
  if (guardErr) return guardErr
  if (provenance === 'ai_candidate') {
    const reason = aiRestriction(doc, cmd)
    if (reason) return { ok: false, code: 'PROVENANCE_PROTECTED', reason }
  }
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
    if (cmd.copyFromId && !src) return { ok: false, code: 'NOT_FOUND', reason: '找不到要複製的來源畫板' }
    const newAbId = nextUid('ab')
    const newIds: string[] = []
    if (src) {
      const srcNodes = src.nodeIds.map((nid) => doc.nodes[nid]).filter((n): n is ProfileNode => Boolean(n))
      const cloned = cloneSubgraph(srcNodes, doc.bindings)
      for (const copy of cloned.nodes) {
        doc.nodes[copy.id] = copy
        newIds.push(copy.id)
      }
      doc.bindings.push(...cloned.bindings)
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
    const removedSet = new Set(removed.nodeIds)
    for (const nid of removed.nodeIds) delete doc.nodes[nid]
    doc.bindings = doc.bindings.filter((b) => !removedSet.has(b.sourceId) && !removedSet.has(b.targetId))
    doc.artboards.splice(idx, 1)
    if (doc.activeArtboardId === removed.id) doc.activeArtboardId = doc.artboards[Math.max(0, idx - 1)].id
    return { ok: true, affectedIds: [removed.id] }
  }
  if (cmd.type === 'doc.auto_tidy') return applyAutoTidy(doc, cmd.artboardId)
  const refResult = applyReference(doc,cmd)
  if (refResult) return refResult
  if (cmd.type === 'node.add') {
    if (cmd.artboardId && !doc.artboards.some((a) => a.id === cmd.artboardId)) {
      return { ok: false, code: 'NOT_FOUND', reason: `找不到指定畫板 ${cmd.artboardId}`, targetId: cmd.artboardId }
    }
    if (!cmd.node.id || doc.nodes[cmd.node.id]) {
      return { ok: false, code: 'DUPLICATE_ID', reason: `節點 ID「${cmd.node.id}」無效或已存在`, targetId: cmd.node.id }
    }
    const resolvedProv = provenance === 'ai_candidate'
      ? { source: 'ai_candidate' as const, note: cmd.node.provenance?.note, updatedAt: new Date().toISOString() }
      : (cmd.node.provenance ?? { source: provenance, updatedAt: new Date().toISOString() })
    const node: ProfileNode = {
      ...deepClone(cmd.node),
      provenance: resolvedProv,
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
    const next = { ...cur, ...cmd.patch } as ProfileNode
    if (provenance === 'ai_candidate') {
      if (next.moduleRef) {
        const overrides = { ...next.moduleRef.overrides }
        for (const [key, value] of Object.entries(cmd.patch)) {
          const param = key === 'w' ? 'width' : key === 'h' && next.type === 'trench' ? 'depth' : key
          overrides[param] = value
        }
        next.moduleRef = { ...next.moduleRef, overrides }
      }
      next.provenance = { source: 'ai_candidate', note: cmd.patch.provenance?.note ?? cur.provenance?.note, updatedAt: new Date().toISOString() }
    }
    const check = validateNodeGeometry(next)
    if (!check.ok) return check
    doc.nodes[cmd.id] = next
    if (next.type === 'dimension') {
      const dp = cmd.patch as Partial<typeof next>
      if (dp.label !== undefined && dp.manualLabelText === undefined) next.manualLabelText = true
      if (dp.dimNumber !== undefined && dp.manualNumber === undefined) next.manualNumber = true
      refreshDimensionNodeLabel(doc, next)
    } else {
      syncDimensionsForNodes(doc, [cmd.id])
    }
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.delete') {
    const deleted: string[] = []
    for (const id of cmd.ids) {
      const n = doc.nodes[id]
      if (!n) continue
      if (n.locked) {
        if (provenance === 'ai_candidate') return { ok: false, code: 'LOCKED', reason: `節點「${n.name}」已鎖定`, targetId: id }
        continue
      }
      if (n.type === 'group') n.childIds.forEach((cid) => { if (doc.nodes[cid]) doc.nodes[cid].parentId = null })
      if (n.parentId && doc.nodes[n.parentId]?.type === 'group') {
        const p = doc.nodes[n.parentId] as GroupNode
        p.childIds = p.childIds.filter((c) => c !== id)
      }
      delete doc.nodes[id]
      for (const board of doc.artboards) board.nodeIds = board.nodeIds.filter((x) => x !== id)
      deleted.push(id)
    }
    if (deleted.length) {
      const delSet = new Set(deleted)
      doc.bindings = doc.bindings.filter((b) => !delSet.has(b.sourceId) && !delSet.has(b.targetId))
      detachDimensionsForRemovedTargets(doc, deleted, '目標結構已刪除')
    }
    return { ok: true, affectedIds: deleted }
  }
  if (cmd.type === 'node.duplicate') {
    const dx = cmd.offsetX ?? 24
    const dy = cmd.offsetY ?? 18
    const sourceNodes = expandWithGroupDescendants(doc, cmd.ids)
    const cloned = cloneSubgraph(sourceNodes, doc.bindings, (orig) => {
      const copy = shiftNode(orig, dx, dy)
      copy.name = `${orig.name} 複製`
      return copy
    })
    const created: string[] = []
    for (const copy of cloned.nodes) {
      doc.nodes[copy.id] = copy
      ab.nodeIds.push(copy.id)
      created.push(copy.id)
    }
    doc.bindings.push(...cloned.bindings)
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created)
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'node.array_horizontal') {
    const count = Math.max(1, Math.min(20, Math.round(cmd.count)))
    const sourceNodes = expandWithGroupDescendants(doc, cmd.ids)
    const created: string[] = []
    for (let i = 1; i <= count; i++) {
      const cloned = cloneSubgraph(sourceNodes, doc.bindings, (orig) => {
        const copy = shiftNode(orig, cmd.pitch * i, 0)
        copy.roleTag = `Array #${i + 1}`
        return copy
      })
      for (const copy of cloned.nodes) {
        doc.nodes[copy.id] = copy
        ab.nodeIds.push(copy.id)
        created.push(copy.id)
      }
      doc.bindings.push(...cloned.bindings)
    }
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created)
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'node.mirror_horizontal') {
    const axis = cmd.axisX ?? ab.width / 2
    const sourceNodes = expandWithGroupDescendants(doc, cmd.ids)
    const cloned = cloneSubgraph(sourceNodes, doc.bindings, (orig) => {
      const mirrored = mirrorNodeX(orig, axis)
      mirrored.roleTag = 'Mirrored'
      return mirrored
    })
    const created: string[] = []
    for (const copy of cloned.nodes) {
      doc.nodes[copy.id] = copy
      ab.nodeIds.push(copy.id)
      created.push(copy.id)
    }
    doc.bindings.push(...cloned.bindings)
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created)
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'node.group') {
    const validIds = cmd.ids.filter((id) => Boolean(doc.nodes[id]))
    if (validIds.length < 2) return { ok: false, code: 'INVALID_COMMAND', reason: '建立群組至少需要選取 2 個物件' }
    const gid = cmd.id?.trim() || nextUid('grp')
    if (doc.nodes[gid]) return { ok: false, code: 'DUPLICATE_ID', reason: `群組 ID「${gid}」已存在`, targetId: gid }
    doc.nodes[gid] = {
      id: gid, type: 'group', name: cmd.name ?? `元件群組 (${validIds.length})`,
      childIds: validIds, visible: true, locked: false, provenance: { source: provenance },
    }
    validIds.forEach((cid) => { doc.nodes[cid].parentId = gid })
    ab.nodeIds.push(gid)
    return { ok: true, createdIds: [gid] }
  }
  if (cmd.type === 'node.create_group') {
    const gid = cmd.id?.trim() || nextUid('grp')
    if (doc.nodes[gid]) return { ok: false, code: 'DUPLICATE_ID', reason: `群組 ID「${gid}」已存在`, targetId: gid }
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
  if (cmd.type === 'node.boolean') {
    const res = applyBooleanOp(doc, cmd.ids, cmd.op, provenance)
    if (res.ok && res.affectedIds?.length) detachDimensionsForRemovedTargets(doc, res.affectedIds, '目標已執行布林運算替換')
    return res
  }
  if (cmd.type === 'node.convert_to_path') {
    const cur = doc.nodes[cmd.id]
    if (!cur) return { ok: false, code: 'NOT_FOUND', reason: '找不到節點' }
    const converted = convertNodeToPath(cur)
    if (!converted) return { ok: false, code: 'INVALID_COMMAND', reason: '此類型節點無法轉為自由路徑' }
    doc.nodes[cmd.id] = converted
    detachParametricDimensionsOnConvert(doc, cmd.id)
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'trench.remove_film_region') {
    const cur = doc.nodes[cmd.id]
    if (!cur || cur.type !== 'trench') return { ok: false, code: 'NOT_FOUND', reason: '找不到指定溝槽' }
    const next: TrenchNode = { ...cur, bottomEtch: cmd.region === 'bottom', removedFilmRegions: cmd.region === 'bottom' ? ['bottom'] : [] }
    const check = validateNodeGeometry(next)
    if (!check.ok) return check
    doc.nodes[cmd.id] = next
    syncDimensionsForNodes(doc, [cmd.id])
    return { ok: true, affectedIds: [cmd.id] }
  }
  if (cmd.type === 'node.align') {
    const res = applyAlignment(doc, cmd.ids, cmd.mode)
    if (res.ok && res.affectedIds?.length) syncDimensionsForNodes(doc, res.affectedIds)
    return res
  }
  const compRes = applyComponentCommand(doc, cmd, provenance)
  if (compRes) return compRes
  const wave2Res = applyWave2Command(doc, cmd, provenance)
  if (wave2Res) return wave2Res
  const dimRes = applyDimensionCommand(doc, cmd, provenance)
  if (dimRes) return dimRes
  const flowRes = applyFlowCommand(doc, cmd, provenance)
  if (flowRes) return flowRes
  return { ok: false, code: 'INVALID_COMMAND', reason: '未支援的命令類型' }
}

function replayMiniDocWithBus(
  mini: ProfileDocument,
  _abId: string,
  cmds: SemanticCommand[],
): { ok: true; doc: ProfileDocument } | { ok: false; reason: string } {
  const b = new ProfileCommandBus(mini)
  const r = b.dispatchBatch(cmds, { skipHistory: true })
  return r.ok ? { ok: true, doc: b.getDocument() } : { ok: false, reason: r.reason }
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
    if (this.doc.processFlow) projectFlowActiveStepOnDoc(this.doc, replayMiniDocWithBus)
    this.undoStack = []
    this.redoStack = []
    this.dirtyFlag = dirty
  }

  applySavedDocument(nextDoc: ProfileDocument): void {
    const snapshot = deepClone(this.doc)
    this.doc = deepClone(nextDoc)
    if (this.doc.processFlow) projectFlowActiveStepOnDoc(this.doc, replayMiniDocWithBus)
    this.recordUndo(snapshot)
    this.dirtyFlag = false
  }

  private recordUndo(snapshot: ProfileDocument): void {
    this.undoStack.push(snapshot)
    if (this.undoStack.length > 60) this.undoStack.shift()
    this.redoStack = []
  }

  setActiveArtboard(id: string): boolean {
    if (!this.doc.artboards.some((a) => a.id === id)) return false
    if (this.doc.activeArtboardId === id) return true
    this.doc = { ...this.doc, activeArtboardId: id }
    return true
  }

  setFlowView(patch: {
    sectionId?: string
    variantId?: string
    stepId?: string
    viewPhase?: 'after' | 'before' | 'delta'
  }): boolean {
    const flow = this.doc.processFlow
    if (!flow) return false
    if (patch.sectionId && !flow.sections.some((s) => s.id === patch.sectionId)) return false
    if (patch.variantId && !flow.variants.some((v) => v.id === patch.variantId)) return false
    if (patch.stepId && patch.stepId !== 'final' && !flow.steps.some((s) => s.id === patch.stepId)) return false
    if (patch.sectionId) flow.activeSectionId = patch.sectionId
    if (patch.variantId) flow.activeVariantId = patch.variantId
    if (patch.stepId) flow.activeStepId = patch.stepId
    if (patch.viewPhase) flow.viewPhase = patch.viewPhase
    projectFlowActiveStepOnDoc(this.doc, replayMiniDocWithBus)
    this.doc = { ...this.doc }
    return true
  }

  dispatch(cmd: SemanticCommand, opts: DispatchOptions = {}): CommandResult {
    return this.dispatchBatch([cmd], opts)
  }

  dispatchBatch(cmds: SemanticCommand[], opts: DispatchOptions = {}): CommandResult {
    if (opts.seed !== undefined) {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(opts.seed)) return { ok: false, code: 'INVALID_COMMAND', reason: '無效的重播識別碼' }
      return withReplayIds(opts.seed, () => this.applyBatch(cmds, opts))
    }
    return this.applyBatch(cmds, opts)
  }

  private applyBatch(cmds: SemanticCommand[], opts: DispatchOptions): CommandResult {
    const snapshot = deepClone(this.doc)
    const working = deepClone(this.doc)
    const provenance = opts.provenance ?? 'user_specified'
    const createdIds: string[] = []
    const affectedIds: string[] = []
    const warnings: string[] = []

    let pendingTarget: LiveStepTarget | null = null
    let pendingStepCmds: SemanticCommand[] = []

    const flushPendingStepEdits = (): boolean => {
      if (pendingStepCmds.length === 0 || !pendingTarget) return true
      const persisted = persistCanvasEditsToTarget(working, pendingTarget, pendingStepCmds)
      pendingStepCmds = []
      pendingTarget = null
      return persisted
    }

    for (let i = 0; i < cmds.length; i++) {
      const cmd = cmds[i]
      const isFlowCmd = cmd.type.startsWith('flow.')
      if (isFlowCmd) {
        if (!flushPendingStepEdits()) {
          return { ok: false, code: 'INVALID_COMMAND', reason: '無法將前段畫布修改保存至原製程站點，整批命令已安全回滾', commandIndex: i }
        }
      }

      const liveGuard = isFlowCmd ? { trackForStep: false, target: null } : checkLiveFlowEditGuard(working, cmd)
      if (liveGuard.error) return { ...liveGuard.error, commandIndex: i }
      const preNodeIds = liveGuard.trackForStep && liveGuard.target && isMultiIdGeneratorCommand(cmd)
        ? new Set(getActiveArtboard(working, liveGuard.target.baseAbId).nodeIds)
        : null

      const res = applySingleCommand(working, cmd, provenance)
      if (!res.ok) return { ...res, commandIndex: i }
      if (res.createdIds?.some(id => Object.hasOwn(snapshot.nodes, id) || createdIds.includes(id))) {
        return { ok: false, code: 'DUPLICATE_ID', reason: '重播識別碼重複，請重新產生候選', commandIndex: i }
      }
      if (res.createdIds) createdIds.push(...res.createdIds)
      if (res.affectedIds) affectedIds.push(...res.affectedIds)
      if (res.warnings) warnings.push(...res.warnings)

      if (isFlowCmd && working.processFlow) {
        projectFlowActiveStepOnDoc(working, replayMiniDocWithBus)
      } else if (liveGuard.trackForStep && liveGuard.target) {
        pendingTarget = liveGuard.target
        recordExecutedStepCommand(cmd, res.createdIds, preNodeIds, working, liveGuard.target.baseAbId, pendingStepCmds)
      }
    }

    if (!flushPendingStepEdits()) {
      return { ok: false, code: 'INVALID_COMMAND', reason: '無法將畫布修改保存至目標製程站點，整批命令已安全回滾' }
    }

    if (provenance === 'ai_candidate') {
      const error = validateAiResult(working)
      if (error) return error
    }
    if (!opts.skipHistory) this.recordUndo(snapshot)
    this.doc = working
    this.doc.updatedAt = new Date().toISOString()
    this.dirtyFlag = true
    return { ok: true, createdIds, affectedIds, warnings: warnings.length ? warnings : undefined }
  }

  undo(): boolean {
    const prev = this.undoStack.pop()
    if (!prev) return false
    const redoEntry = deepClone(this.doc)
    if (redoEntry.artboards.some((a) => a.id === prev.activeArtboardId)) {
      redoEntry.activeArtboardId = prev.activeArtboardId
    }
    this.redoStack.push(redoEntry)
    this.doc = prev
    this.dirtyFlag = true
    return true
  }

  redo(): boolean {
    const next = this.redoStack.pop()
    if (!next) return false
    const undoEntry = deepClone(this.doc)
    if (undoEntry.artboards.some((a) => a.id === next.activeArtboardId)) {
      undoEntry.activeArtboardId = next.activeArtboardId
    }
    this.undoStack.push(undoEntry)
    this.doc = next
    this.dirtyFlag = true
    return true
  }
}

export type { BranchNode }
