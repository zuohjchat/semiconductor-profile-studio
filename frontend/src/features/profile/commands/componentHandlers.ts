import type { ProfileDocument, ProvenanceSource } from '../document/types'
import { assignUniqueNumbersToClonedDimensions } from './dimensionHandlers'
import { cloneSubgraph, expandWithGroupDescendants, extractInternalBindings } from './cloneHelper'
import { getActiveArtboard, getNodeBounds, nextUid, shiftNode } from './operations'
import type { CommandResult, SemanticCommand } from './types'

export function applyComponentCommand(
  doc: ProfileDocument,
  cmd: SemanticCommand,
  provenance: ProvenanceSource,
): CommandResult | null {
  const ab = getActiveArtboard(doc)
  if (cmd.type === 'component.save') {
    const valid = expandWithGroupDescendants(doc, cmd.ids)
    if (!valid.length) return { ok: false, code: 'INVALID_COMMAND', reason: '請先選取至少一個物件再存為個人元件' }
    const boxes = valid.filter((n) => n.type !== 'group').map(getNodeBounds)
    const minX = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0
    const minY = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
    const compId = nextUid('comp')
    const validIdSet = new Set(valid.map((n) => n.id))
    const internalBindings = extractInternalBindings(doc.bindings, validIdSet)
    const shifted = valid.map((n) => {
      const c = shiftNode(n, -minX, -minY)
      if (c.parentId && !validIdSet.has(c.parentId)) c.parentId = null
      if (c.type === 'group') c.childIds = c.childIds.filter((cid) => validIdSet.has(cid))
      if (c.type === 'branch' && c.attachTrenchId && !validIdSet.has(c.attachTrenchId)) c.attachTrenchId = null
      if (c.type === 'callout' && c.targetNodeId && !validIdSet.has(c.targetNodeId)) c.targetNodeId = undefined
      return c
    })
    doc.components.push({
      id: compId,
      name: cmd.name.trim() || `我的元件 ${doc.components.length + 1}`,
      nodes: shifted,
      bindings: internalBindings,
    })
    return { ok: true, createdIds: [compId] }
  }
  if (cmd.type === 'component.insert') {
    const comp = doc.components.find((c) => c.id === cmd.componentId)
    if (!comp) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定的個人元件' }
    const targetAb = getActiveArtboard(doc, cmd.artboardId)
    const ox = cmd.x ?? Math.round(targetAb.width * 0.35)
    const oy = cmd.y ?? Math.round(targetAb.height * 0.3)
    const cloned = cloneSubgraph(
      comp.nodes,
      comp.bindings ?? [],
      (orig) => shiftNode(orig, ox, oy),
      { source: provenance, note: `由個人元件「${comp.name}」插入` },
    )
    const created: string[] = []
    for (const copy of cloned.nodes) {
      doc.nodes[copy.id] = copy
      targetAb.nodeIds.push(copy.id)
      created.push(copy.id)
    }
    doc.bindings.push(...cloned.bindings)
    assignUniqueNumbersToClonedDimensions(doc, ab.id, created)
    return { ok: true, createdIds: created }
  }
  if (cmd.type === 'component.delete') {
    const idx = doc.components.findIndex((c) => c.id === cmd.componentId)
    if (idx < 0) return { ok: false, code: 'NOT_FOUND', reason: '找不到指定的個人元件' }
    doc.components.splice(idx, 1)
    return { ok: true, affectedIds: [cmd.componentId] }
  }
  return null
}
