import type {
  ProfileDocument,
  ProfileNode,
  ProvenanceRecord,
  StructuralBinding,
} from '../document/types'
import { deepClone, nextUid } from './operations'

export interface ClonedSubgraph {
  nodes: ProfileNode[]
  bindings: StructuralBinding[]
  idMap: Map<string, string>
}

/**
 * Expand a list of node IDs to include all nested group descendants, preserving order.
 */
export function expandWithGroupDescendants(doc: ProfileDocument, ids: string[]): ProfileNode[] {
  const seen = new Set<string>()
  const result: ProfileNode[] = []
  const visit = (id: string) => {
    if (seen.has(id)) return
    const node = doc.nodes[id]
    if (!node) return
    seen.add(id)
    result.push(node)
    if (node.type === 'group') {
      for (const cid of node.childIds) visit(cid)
    }
  }
  for (const id of ids) visit(id)
  return result
}

/**
 * Clone a set of nodes and their internal bindings, rebuilding a full ID map
 * so parentId, group.childIds, branch.attachTrenchId, callout.targetNodeId,
 * and StructuralBinding sourceId/targetId never dangle or cross-link to originals.
 */
export function cloneSubgraph(
  sourceNodes: ProfileNode[],
  sourceBindings: StructuralBinding[],
  transform: (node: ProfileNode) => ProfileNode = (n) => deepClone(n),
  overrideProvenance?: ProvenanceRecord,
): ClonedSubgraph {
  const idMap = new Map<string, string>()
  for (const orig of sourceNodes) {
    idMap.set(orig.id, nextUid(orig.type.slice(0, 2)))
  }

  const nodes: ProfileNode[] = []
  for (const orig of sourceNodes) {
    const copy = transform(orig)
    copy.id = idMap.get(orig.id)!
    copy.parentId = orig.parentId && idMap.has(orig.parentId) ? idMap.get(orig.parentId)! : null
    if (copy.type === 'group') {
      copy.childIds = copy.childIds
        .map((cid) => idMap.get(cid))
        .filter((cid): cid is string => Boolean(cid))
    }
    if (copy.type === 'branch') {
      copy.attachTrenchId =
        copy.attachTrenchId && idMap.has(copy.attachTrenchId)
          ? idMap.get(copy.attachTrenchId)!
          : null
    }
    if (copy.type === 'callout') {
      copy.targetNodeId =
        copy.targetNodeId && idMap.has(copy.targetNodeId)
          ? idMap.get(copy.targetNodeId)!
          : undefined
    }
    if (copy.type === 'dimension') {
      const hadPrimary = Boolean(copy.targetNodeId)
      const hadSecondary = Boolean(copy.secondaryTargetNodeId)
      const mappedPrimary = copy.targetNodeId && idMap.has(copy.targetNodeId) ? idMap.get(copy.targetNodeId)! : undefined
      const mappedSecondary = copy.secondaryTargetNodeId && idMap.has(copy.secondaryTargetNodeId) ? idMap.get(copy.secondaryTargetNodeId)! : undefined
      copy.targetNodeId = mappedPrimary
      copy.secondaryTargetNodeId = mappedSecondary
      if ((hadPrimary && !mappedPrimary) || (hadSecondary && !mappedSecondary)) {
        // Cloned without its target structure: never dangle or show stale engineering value
        copy.status = 'detached'
        copy.statusReason = '複製未含原目標結構，已解除關聯'
        copy.autoKey = undefined
        if (!copy.manualLabelText) {
          const base = copy.displayName || copy.name || '標線'
          copy.label = copy.dimNumber ? `[${copy.dimNumber}] [已失聯] ${base}` : `[已失聯] ${base}`
        }
      } else if (mappedPrimary && copy.featureKind) {
        copy.autoKey = `${mappedPrimary}:${mappedSecondary ?? ''}:${copy.featureKind}:${copy.location ?? 'center'}`
      }
    }
    if (copy.moduleRef) {
      // Independent clones get a fresh instanceId so editing one never pollutes the source
      copy.moduleRef = { ...deepClone(copy.moduleRef), instanceId: nextUid('minst') }
    }
    if (overrideProvenance) {
      copy.provenance = { ...overrideProvenance }
    }
    nodes.push(copy)
  }

  const bindings: StructuralBinding[] = []
  for (const b of sourceBindings) {
    const newSrc = idMap.get(b.sourceId)
    const newTgt = idMap.get(b.targetId)
    if (newSrc && newTgt) {
      bindings.push({
        ...deepClone(b),
        id: nextUid('bind'),
        sourceId: newSrc,
        targetId: newTgt,
      })
    }
  }

  return { nodes, bindings, idMap }
}

/**
 * Filter bindings whose both endpoints belong to a given node set (used when saving a component).
 */
export function extractInternalBindings(
  bindings: StructuralBinding[],
  nodeIds: Set<string>,
): StructuralBinding[] {
  return bindings
    .filter((b) => nodeIds.has(b.sourceId) && nodeIds.has(b.targetId))
    .map((b) => deepClone(b))
}
