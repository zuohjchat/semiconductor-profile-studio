import type {
  CalloutNode,
  DimensionNode,
  EngineeringSpec,
  ProfileDocument,
  ProfileNode,
  ProvenanceSource,
  SpecUnit,
} from '../document/types'
import { cloneSubgraph } from './cloneHelper'
import { isNodeProtected } from './provenanceGuard'
import { deepClone, getActiveArtboard, getNodeBounds, nextUid, shiftNode } from './operations'
import { syncDimensionsForNodes, syncDimensionsForSpecChange } from '../annotations/specDimensions'
import type { CommandResult, SemanticCommand } from './types'

const LENGTH_UNITS: SpecUnit[] = ['nm', 'um', 'A']

export function areUnitsCompatible(a: SpecUnit, b: SpecUnit): boolean {
  if (a === b) return true
  return LENGTH_UNITS.includes(a) && LENGTH_UNITS.includes(b)
}

export function convertUnitValue(val: number, from: SpecUnit, to: SpecUnit): number {
  if (from === to) return val
  const toNm = (v: number, u: SpecUnit) => (u === 'um' ? v * 1000 : u === 'A' ? v * 0.1 : v)
  const fromNm = (v: number, u: SpecUnit) => (u === 'um' ? v / 1000 : u === 'A' ? v * 10 : v)
  if (LENGTH_UNITS.includes(from) && LENGTH_UNITS.includes(to)) return fromNm(toNm(val, from), to)
  return val
}

export function formatSpecLabel(spec: Pick<EngineeringSpec, 'nominal' | 'min' | 'max' | 'unit'>): string {
  const u = spec.unit === 'um' ? 'μm' : spec.unit === 'A' ? 'Å' : spec.unit === 'deg' ? '°' : spec.unit === 'ratio' ? '' : spec.unit
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3))))
  if (spec.nominal !== undefined && spec.min !== undefined && spec.max !== undefined) {
    const plus = Number((spec.max - spec.nominal).toFixed(3))
    const minus = Number((spec.nominal - spec.min).toFixed(3))
    if (Math.abs(plus - minus) < 1e-6 && plus > 0) {
      return `${fmt(spec.nominal)} ± ${fmt(plus)} ${u}`.trim()
    }
    return `${fmt(spec.nominal)} (${fmt(spec.min)}–${fmt(spec.max)}) ${u}`.trim()
  }
  if (spec.nominal !== undefined) return `${fmt(spec.nominal)} ${u}`.trim()
  if (spec.min !== undefined && spec.max !== undefined) return `${fmt(spec.min)}–${fmt(spec.max)} ${u}`.trim()
  if (spec.min !== undefined) return `≥ ${fmt(spec.min)} ${u}`.trim()
  if (spec.max !== undefined) return `≤ ${fmt(spec.max)} ${u}`.trim()
  return ''
}

export function validateSpecRange(spec: Pick<EngineeringSpec, 'nominal' | 'min' | 'max' | 'unit' | 'designValue'>): string | null {
  const { nominal, min, max, designValue } = spec
  for (const v of [nominal, min, max, designValue]) {
    if (v !== undefined && (!Number.isFinite(v) || (spec.unit !== 'deg' && v < 0))) {
      return '規格數值必須為有限非負數'
    }
  }
  if (nominal === undefined && min === undefined && max === undefined && designValue === undefined) {
    return '請至少填寫實際設計值、標稱值或上下限之一'
  }
  if (min !== undefined && max !== undefined && min > max) {
    return `下限 (${min}) 不可大於上限 (${max})`
  }
  if (nominal !== undefined && min !== undefined && nominal < min) {
    return `標稱值 (${nominal}) 不可小於下限 (${min})`
  }
  if (nominal !== undefined && max !== undefined && nominal > max) {
    return `標稱值 (${nominal}) 不可大於上限 (${max})`
  }
  return null
}

function syncBoundDimensions(doc: ProfileDocument, nodeId: string, paramKey: string, spec: EngineeringSpec | null) {
  syncDimensionsForSpecChange(doc, nodeId, paramKey, spec)
}

function applyParamToModuleNode(node: ProfileNode, paramKey: string, value: number | string | boolean) {
  const rec = node as unknown as Record<string, unknown>
  if (paramKey === 'depth' && node.type === 'trench' && typeof value === 'number') {
    node.h = value
    node.specs = { ...(node.specs ?? {}), depth: { ...(node.specs?.depth ?? { unit: 'um' }), nominal: value } }
    return
  }
  if (paramKey === 'width' && (node.type === 'trench' || node.type === 'layer' || node.type === 'implant') && typeof value === 'number') {
    node.w = value
    node.specs = { ...(node.specs ?? {}), width: { ...(node.specs?.width ?? { unit: 'um' }), nominal: value } }
    return
  }
  if (paramKey === 'oxideThick' && (node.type === 'trench' || node.type === 'branch') && typeof value === 'number') {
    node.oxideThick = value
    return
  }
  if (paramKey === 'taper' && node.type === 'trench' && typeof value === 'number') {
    node.taper = value
    return
  }
  if (paramKey === 'radius' && (node.type === 'trench' || node.type === 'implant') && typeof value === 'number') {
    node.radius = value
    return
  }
  if (paramKey === 'thickness' && node.type === 'layer' && typeof value === 'number') {
    node.specs = { ...(node.specs ?? {}), thickness: { ...(node.specs?.thickness ?? { unit: 'nm' }), nominal: value } }
    return
  }
  if (paramKey in rec && typeof rec[paramKey] === typeof value) {
    rec[paramKey] = value
  }
}

function findMatchingNode(doc: ProfileDocument, artboardNodeIds: string[], srcNode: ProfileNode): ProfileNode | null {
  for (const nid of artboardNodeIds) {
    const cand = doc.nodes[nid]
    if (!cand || cand.type !== srcNode.type) continue
    if (srcNode.moduleRef?.slotKey && cand.moduleRef?.slotKey === srcNode.moduleRef.slotKey) return cand
    if (srcNode.roleTag && cand.roleTag === srcNode.roleTag) return cand
  }
  return null
}

export function applyWave2Command(
  doc: ProfileDocument,
  cmd: SemanticCommand,
  provenance: ProvenanceSource,
): CommandResult | null {
  if (cmd.type === 'spec.set') {
    const node = doc.nodes[cmd.nodeId]
    if (!node) return { ok: false, code: 'NOT_FOUND', reason: `找不到節點 ${cmd.nodeId}`, targetId: cmd.nodeId }
    if (node.locked) return { ok: false, code: 'LOCKED', reason: `節點「${node.name}」已鎖定`, targetId: node.id }
    if (cmd.spec === null) {
      if (node.specs) delete node.specs[cmd.paramKey]
      syncBoundDimensions(doc, node.id, cmd.paramKey, null)
      return { ok: true, affectedIds: [node.id] }
    }
    const err = validateSpecRange(cmd.spec)
    if (err) return { ok: false, code: 'SPEC_RANGE_INVALID', reason: err, targetId: node.id }
    const prev = node.specs?.[cmd.paramKey]
    const nextSpec: EngineeringSpec = {
      ...deepClone(cmd.spec),
      designValue: cmd.spec.designValue !== undefined ? cmd.spec.designValue : prev?.designValue,
      location: cmd.spec.location !== undefined ? cmd.spec.location : prev?.location,
      sourceRef: cmd.spec.sourceRef !== undefined ? cmd.spec.sourceRef : prev?.sourceRef,
      version: cmd.spec.version !== undefined ? cmd.spec.version : prev?.version,
      sharedVarId: cmd.spec.sharedVarId !== undefined ? cmd.spec.sharedVarId : prev?.sharedVarId,
      measurement: cmd.spec.measurement !== undefined ? deepClone(cmd.spec.measurement) : (prev?.measurement ? deepClone(prev.measurement) : undefined),
      measurements: cmd.spec.measurements !== undefined ? deepClone(cmd.spec.measurements) : (prev?.measurements ? deepClone(prev.measurements) : undefined),
      provenance: cmd.spec.provenance ?? { source: provenance, updatedAt: new Date().toISOString() },
    }
    node.specs = { ...(node.specs ?? {}), [cmd.paramKey]: nextSpec }
    if (node.type === 'layer' && cmd.paramKey === 'thickness') {
      node.physicalSpec = formatSpecLabel(nextSpec)
    }
    syncBoundDimensions(doc, node.id, cmd.paramKey, nextSpec)
    return { ok: true, affectedIds: [node.id] }
  }

  if (cmd.type === 'spec.create_shared') {
    const err = validateSpecRange(cmd)
    if (err) return { ok: false, code: 'SPEC_RANGE_INVALID', reason: err }
    if (!doc.sharedSpecs) doc.sharedSpecs = {}
    const id = cmd.varId || nextUid('svar')
    if (doc.sharedSpecs[id]) return { ok: false, code: 'DUPLICATE_ID', reason: `共用變數 ${id} 已存在`, targetId: id }
    doc.sharedSpecs[id] = {
      id,
      name: cmd.name.trim() || id,
      nominal: cmd.nominal,
      min: cmd.min,
      max: cmd.max,
      unit: cmd.unit,
      note: cmd.note,
    }
    const affected: string[] = []
    for (const t of cmd.bindTargets ?? []) {
      const node = doc.nodes[t.nodeId]
      if (!node) return { ok: false, code: 'NOT_FOUND', reason: `找不到綁定節點 ${t.nodeId}`, targetId: t.nodeId }
      const existing = node.specs?.[t.paramKey]
      if (existing && !areUnitsCompatible(existing.unit, cmd.unit)) {
        return { ok: false, code: 'UNIT_MISMATCH', reason: `單位不相容：${existing.unit} 與 ${cmd.unit}`, targetId: node.id }
      }
      const nextSpec: EngineeringSpec = {
        nominal: cmd.nominal,
        min: cmd.min,
        max: cmd.max,
        unit: cmd.unit,
        sharedVarId: id,
        measurement: existing?.measurement ? deepClone(existing.measurement) : undefined,
        measurements: existing?.measurements ? deepClone(existing.measurements) : undefined,
        provenance: { source: provenance, updatedAt: new Date().toISOString() },
      }
      node.specs = { ...(node.specs ?? {}), [t.paramKey]: nextSpec }
      if (node.type === 'layer' && t.paramKey === 'thickness') node.physicalSpec = formatSpecLabel(nextSpec)
      syncBoundDimensions(doc, node.id, t.paramKey, nextSpec)
      affected.push(node.id)
    }
    return { ok: true, createdIds: [id], affectedIds: affected }
  }

  if (cmd.type === 'spec.update_shared') {
    const shared = doc.sharedSpecs?.[cmd.varId]
    if (!shared) return { ok: false, code: 'NOT_FOUND', reason: `找不到共用規格變數 ${cmd.varId}`, targetId: cmd.varId }
    const nextUnit = cmd.unit ?? shared.unit
    if (!areUnitsCompatible(shared.unit, nextUnit)) {
      return { ok: false, code: 'UNIT_MISMATCH', reason: `單位不相容：${shared.unit} 與 ${nextUnit}`, targetId: cmd.varId }
    }
    const candidate = {
      ...shared,
      name: cmd.name !== undefined ? cmd.name.trim() || shared.name : shared.name,
      nominal: cmd.nominal !== undefined ? cmd.nominal : shared.nominal,
      min: cmd.min !== undefined ? cmd.min : shared.min,
      max: cmd.max !== undefined ? cmd.max : shared.max,
      unit: nextUnit,
    }
    const err = validateSpecRange(candidate)
    if (err) return { ok: false, code: 'SPEC_RANGE_INVALID', reason: err, targetId: cmd.varId }

    // Pre-check every bound node before mutating anything (atomic!)
    const bound: Array<{ node: ProfileNode; paramKey: string }> = []
    for (const node of Object.values(doc.nodes)) {
      if (!node.specs) continue
      for (const [paramKey, sp] of Object.entries(node.specs)) {
        if (sp.sharedVarId !== cmd.varId) continue
        if (node.locked) {
          return { ok: false, code: 'LOCKED', reason: `共用節點「${node.name}」已鎖定，已保留原值`, targetId: node.id }
        }
        bound.push({ node, paramKey })
      }
    }

    doc.sharedSpecs![cmd.varId] = candidate
    const affected: string[] = []
    for (const { node, paramKey } of bound) {
      const prev = node.specs![paramKey]
      const updatedSpec: EngineeringSpec = {
        ...prev,
        nominal: candidate.nominal,
        min: candidate.min,
        max: candidate.max,
        unit: candidate.unit,
        sharedVarId: cmd.varId,
        provenance: { source: provenance, updatedAt: new Date().toISOString() },
      }
      node.specs![paramKey] = updatedSpec
      if (node.type === 'layer' && paramKey === 'thickness') node.physicalSpec = formatSpecLabel(updatedSpec)
      syncBoundDimensions(doc, node.id, paramKey, updatedSpec)
      affected.push(node.id)
    }
    return { ok: true, affectedIds: affected }
  }

  if (cmd.type === 'spec.bind_shared') {
    const node = doc.nodes[cmd.nodeId]
    const shared = doc.sharedSpecs?.[cmd.varId]
    if (!node) return { ok: false, code: 'NOT_FOUND', reason: `找不到節點 ${cmd.nodeId}`, targetId: cmd.nodeId }
    if (!shared) return { ok: false, code: 'NOT_FOUND', reason: `找不到共用規格變數 ${cmd.varId}`, targetId: cmd.varId }
    if (node.locked) return { ok: false, code: 'LOCKED', reason: `節點「${node.name}」已鎖定`, targetId: node.id }
    const existing = node.specs?.[cmd.paramKey]
    if (existing && !areUnitsCompatible(existing.unit, shared.unit)) {
      return { ok: false, code: 'UNIT_MISMATCH', reason: `單位不相容：${existing.unit} 與 ${shared.unit}`, targetId: node.id }
    }
    const nextSpec: EngineeringSpec = {
      nominal: shared.nominal,
      min: shared.min,
      max: shared.max,
      unit: shared.unit,
      sharedVarId: shared.id,
      measurement: existing?.measurement ? deepClone(existing.measurement) : undefined,
      measurements: existing?.measurements ? deepClone(existing.measurements) : undefined,
      provenance: { source: provenance, updatedAt: new Date().toISOString() },
    }
    node.specs = { ...(node.specs ?? {}), [cmd.paramKey]: nextSpec }
    if (node.type === 'layer' && cmd.paramKey === 'thickness') node.physicalSpec = formatSpecLabel(nextSpec)
    syncBoundDimensions(doc, node.id, cmd.paramKey, nextSpec)
    return { ok: true, affectedIds: [node.id] }
  }

  if (cmd.type === 'spec.unbind_shared') {
    const node = doc.nodes[cmd.nodeId]
    if (!node) return { ok: false, code: 'NOT_FOUND', reason: `找不到節點 ${cmd.nodeId}`, targetId: cmd.nodeId }
    const existing = node.specs?.[cmd.paramKey]
    if (!existing) return { ok: false, code: 'NOT_FOUND', reason: `節點「${node.name}」沒有 ${cmd.paramKey} 規格`, targetId: node.id }
    // Preserve current effective value locally and detach from shared variable
    node.specs![cmd.paramKey] = { ...deepClone(existing), sharedVarId: null }
    return { ok: true, affectedIds: [node.id] }
  }

  if (cmd.type === 'artboard.sync_style') {
    const src = doc.artboards.find((a) => a.id === cmd.sourceArtboardId)
    if (!src) return { ok: false, code: 'NOT_FOUND', reason: '找不到來源畫板', targetId: cmd.sourceArtboardId }
    if (cmd.pubStyle) doc.pubStyle = cmd.pubStyle
    const stylePatch = cmd.styleOverrides ?? src.styleOverrides
    const affected: string[] = []
    const warnings: string[] = []
    for (const targetId of cmd.targetArtboardIds) {
      const target = doc.artboards.find((a) => a.id === targetId)
      if (!target) {
        warnings.push(`略過不存在的畫板 ${targetId}`)
        continue
      }
      if (stylePatch) {
        target.styleOverrides = { ...(target.styleOverrides ?? {}), ...deepClone(stylePatch) }
      }
      affected.push(target.id)
      if (cmd.syncAnnotations && target.id !== src.id) {
        for (const nid of src.nodeIds) {
          const ann = doc.nodes[nid]
          if (!ann || (ann.type !== 'callout' && ann.type !== 'dimension')) continue
          const srcTargetId = ann.targetNodeId
          if (!srcTargetId || !doc.nodes[srcTargetId]) {
            warnings.push(`標註「${ann.name}」未綁定物件，已略過位置同步`)
            continue
          }
          const matchedTarget = findMatchingNode(doc, target.nodeIds, doc.nodes[srcTargetId])
          if (!matchedTarget) {
            warnings.push(`畫板「${target.name}」找不到與「${doc.nodes[srcTargetId].name}」對應的結構，略過標註位置同步`)
            continue
          }
          const srcB = getNodeBounds(doc.nodes[srcTargetId])
          const dstB = getNodeBounds(matchedTarget)
          const matchedAnn = target.nodeIds
            .map((id) => doc.nodes[id])
            .find((n): n is CalloutNode | DimensionNode => Boolean(n && n.type === ann.type && n.targetNodeId === matchedTarget.id))
          if (!matchedAnn) continue
          if (ann.type === 'callout' && matchedAnn.type === 'callout') {
            matchedAnn.x = dstB.x + (ann.x - srcB.x)
            matchedAnn.y = dstB.y + (ann.y - srcB.y)
            matchedAnn.tx = dstB.x + (ann.tx - srcB.x)
            matchedAnn.ty = dstB.y + (ann.ty - srcB.y)
          } else if (ann.type === 'dimension' && matchedAnn.type === 'dimension') {
            matchedAnn.x1 = dstB.x + (ann.x1 - srcB.x)
            matchedAnn.y1 = dstB.y + (ann.y1 - srcB.y)
            matchedAnn.x2 = dstB.x + (ann.x2 - srcB.x)
            matchedAnn.y2 = dstB.y + (ann.y2 - srcB.y)
          }
        }
      }
    }
    return { ok: true, affectedIds: affected, warnings: warnings.length ? warnings : undefined }
  }

  if (cmd.type === 'module.insert') {
    const ab = getActiveArtboard(doc, cmd.artboardId)
    const cloned = cloneSubgraph(cmd.nodes, cmd.bindings ?? [])
    const bounds = cloned.nodes.map(getNodeBounds)
    const minX = bounds.length ? Math.min(...bounds.map((b) => b.x)) : 0
    const minY = bounds.length ? Math.min(...bounds.map((b) => b.y)) : 0
    const dx = cmd.x !== undefined ? cmd.x - minX : 0
    const dy = cmd.y !== undefined ? cmd.y - minY : 0
    const instanceId = nextUid('minst')
    const created: string[] = []
    if (Object.values(doc.nodes).some(n => n.moduleRef?.instanceId === instanceId) ||
        cloned.bindings.some(b => doc.bindings.some(old => old.id === b.id))) {
      return { ok: false, code: 'DUPLICATE_ID', reason: '模組或依附識別碼重複' }
    }
    cloned.nodes.forEach((copy, idx) => {
      if (dx || dy) copy = shiftNode(copy, dx, dy)
      if (cmd.mode === 'pinned') {
        copy.moduleRef = {
          moduleId: cmd.moduleId,
          moduleName: cmd.moduleName,
          versionNum: cmd.versionNum,
          instanceId,
          slotKey: copy.moduleRef?.slotKey || copy.roleTag || `slot_${idx}`,
          overrides: {},
        }
      } else {
        delete copy.moduleRef
      }
      // Reuse never downgrades a protected source. A pinned template is still
      // a template when manually placed, not a manually authored geometry.
      if (!isNodeProtected(copy) && !(cmd.mode === 'pinned' && provenance === 'user_specified' && copy.provenance)) {
        copy.provenance = { source: provenance, updatedAt: new Date().toISOString() }
      }
      doc.nodes[copy.id] = copy
      ab.nodeIds.push(copy.id)
      created.push(copy.id)
    })
    doc.bindings.push(...cloned.bindings)
    return { ok: true, createdIds: created }
  }

  if (cmd.type === 'module.set_override') {
    const targets = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId)
    if (!targets.length) return { ok: false, code: 'NOT_FOUND', reason: `找不到模組實例 ${cmd.instanceId}`, targetId: cmd.instanceId }
    for (const node of targets) {
      if (node.locked) return { ok: false, code: 'LOCKED', reason: `節點「${node.name}」已鎖定`, targetId: node.id }
      node.moduleRef!.overrides = { ...(node.moduleRef!.overrides ?? {}), [cmd.paramKey]: cmd.value }
      applyParamToModuleNode(node, cmd.paramKey, cmd.value)
    }
    syncDimensionsForNodes(doc, targets.map((n) => n.id))
    return { ok: true, affectedIds: targets.map((n) => n.id) }
  }

  if (cmd.type === 'module.clear_override') {
    const targets = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId)
    if (!targets.length) return { ok: false, code: 'NOT_FOUND', reason: `找不到模組實例 ${cmd.instanceId}`, targetId: cmd.instanceId }
    for (const node of targets) {
      if (node.moduleRef?.overrides) delete node.moduleRef.overrides[cmd.paramKey]
      if (cmd.defaultValue !== undefined) applyParamToModuleNode(node, cmd.paramKey, cmd.defaultValue)
    }
    syncDimensionsForNodes(doc, targets.map((n) => n.id))
    return { ok: true, affectedIds: targets.map((n) => n.id) }
  }

  if (cmd.type === 'module.upgrade_instance') {
    const targets = Object.values(doc.nodes).filter((n) => n.moduleRef?.instanceId === cmd.instanceId)
    if (!targets.length) return { ok: false, code: 'NOT_FOUND', reason: `找不到模組實例 ${cmd.instanceId}`, targetId: cmd.instanceId }
    const effectiveOverrides = cmd.preservedOverrides ?? targets[0].moduleRef!.overrides ?? {}
    for (const node of targets) {
      node.moduleRef!.versionNum = cmd.targetVersionNum
      node.moduleRef!.overrides = { ...effectiveOverrides }
      for (const [k, v] of Object.entries(cmd.newDefaults)) {
        if (!(k in effectiveOverrides)) applyParamToModuleNode(node, k, v)
      }
      for (const [k, v] of Object.entries(effectiveOverrides)) {
        applyParamToModuleNode(node, k, v)
      }
    }
    syncDimensionsForNodes(doc, targets.map((n) => n.id))
    return { ok: true, affectedIds: targets.map((n) => n.id) }
  }

  return null
}
