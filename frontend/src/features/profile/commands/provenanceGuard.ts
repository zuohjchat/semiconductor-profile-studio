import type { ProfileDocument, ProfileNode, ProvenanceSource } from '../document/types'
import type { CommandError, SemanticCommand } from './types'

const PROTECTED_SOURCES = new Set<ProvenanceSource>([
  'user_specified',
  'manual_trace',
  'enterprise_spec',
  'approved',
])

export function isNodeProtected(node: ProfileNode | undefined): boolean {
  if (!node) return false
  if (node.provenance?.lockedByUser) return true
  const src = node.provenance?.source
  return Boolean(src && PROTECTED_SOURCES.has(src))
}

function protectErr(targetId: string, reason: string): CommandError {
  return { ok: false, code: 'PROVENANCE_PROTECTED', targetId, reason }
}

function checkIdsProtected(doc: ProfileDocument, ids: string[], action: string): CommandError | null {
  for (const id of ids) {
    const node = doc.nodes[id]
    if (!node) continue
    if (isNodeProtected(node)) {
      return protectErr(id, `AI 不可${action}受保護的節點「${node.name}」(${node.provenance?.source ?? 'locked'})`)
    }
    if (node.type === 'group') {
      const childErr = checkIdsProtected(doc, node.childIds, action)
      if (childErr) return childErr
    }
  }
  return null
}

/**
 * Enforce HD-13 / AI safety boundary across ALL direct and indirect mutations.
 * Returns a CommandError if the command violates AI provenance protection.
 */
export function checkAiCommandGuard(
  doc: ProfileDocument,
  cmd: SemanticCommand,
  provenance: ProvenanceSource,
): CommandError | null {
  if (provenance !== 'ai_candidate') return null

  if (cmd.type === 'node.add') {
    const claimed = cmd.node.provenance?.source
    if (claimed && claimed !== 'ai_candidate') {
      return protectErr(cmd.node.id, `AI 不可偽造來源標記 (${claimed})，僅能建立 ai_candidate`)
    }
    return null
  }
  if (cmd.type === 'node.update') {
    const claimed = cmd.patch.provenance?.source
    if (claimed && claimed !== 'ai_candidate') {
      return protectErr(cmd.id, `AI 不可將節點來源修改為 ${claimed}`)
    }
    return checkIdsProtected(doc, [cmd.id], '修改')
  }
  if (cmd.type === 'node.delete') {
    return checkIdsProtected(doc, cmd.ids, '刪除')
  }
  if (cmd.type === 'doc.delete_artboard') {
    const ab = doc.artboards.find((a) => a.id === cmd.artboardId)
    if (ab) return checkIdsProtected(doc, ab.nodeIds, '透過刪除畫板間接移除')
    return null
  }
  if (cmd.type === 'node.boolean') {
    return checkIdsProtected(doc, cmd.ids, '透過布林運算替換')
  }
  if (cmd.type === 'node.convert_to_path') {
    return checkIdsProtected(doc, [cmd.id], '轉為自由路徑並覆寫')
  }
  if (cmd.type === 'trench.remove_film_region') {
    return checkIdsProtected(doc, [cmd.id], '修改膜層區域')
  }
  if (cmd.type === 'node.align') {
    return checkIdsProtected(doc, cmd.ids, '移動對齊')
  }
  if (cmd.type === 'node.set_parent' || cmd.type === 'node.reorder') {
    return checkIdsProtected(doc, [cmd.id], '變更層級或順序')
  }
  if (cmd.type === 'node.z_order') {
    return checkIdsProtected(doc, cmd.ids, '變更圖層順序')
  }
  if (cmd.type === 'node.ungroup') {
    return checkIdsProtected(doc, [cmd.groupId], '解散群組')
  }
  if (cmd.type === 'spec.set' || cmd.type === 'spec.bind_shared' || cmd.type === 'spec.unbind_shared' || cmd.type === 'spec.add_measurement' || cmd.type === 'spec.remove_measurement') {
    return checkIdsProtected(doc, [cmd.nodeId], '修改工程規格或實測紀錄')
  }
  if (cmd.type === 'dim.assign_group') {
    return checkIdsProtected(doc, cmd.ids, '變更標線群組')
  }
  if (cmd.type === 'spec.create_shared' && cmd.bindTargets?.length) {
    return checkIdsProtected(doc, cmd.bindTargets.map((t) => t.nodeId), '綁定共用規格')
  }
  if (cmd.type === 'spec.update_shared') {
    const boundIds = Object.values(doc.nodes)
      .filter((n) => n.specs && Object.values(n.specs).some((s) => s.sharedVarId === cmd.varId))
      .map((n) => n.id)
    return checkIdsProtected(doc, boundIds, '透過共用變數修改工程規格')
  }
  if (cmd.type === 'module.set_override' || cmd.type === 'module.clear_override' || cmd.type === 'module.upgrade_instance') {
    const instIds = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId).map((n) => n.id)
    return checkIdsProtected(doc, instIds, '修改模組實例')
  }
  if (cmd.type === 'doc.auto_tidy') {
    const ab = doc.artboards.find((a) => a.id === (cmd.artboardId ?? doc.activeArtboardId))
    if (ab) {
      const calloutIds = ab.nodeIds.filter((id) => {
        const t = doc.nodes[id]?.type
        return t === 'callout' || t === 'dimension'
      })
      return checkIdsProtected(doc, calloutIds, '自動整理移動')
    }
  }
  return null
}
