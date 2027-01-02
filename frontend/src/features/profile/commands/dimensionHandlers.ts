import type {
  DimensionGroup,
  DimensionNode,
  ProfileDocument,
  ProvenanceSource,
} from '../document/types'
import {
  buildAutoDimensionCommands,
  generateAutoDimensionCandidates,
} from '../annotations/autoDimension'
import {
  DEFAULT_DIMENSION_GROUP_PRESETS,
  allocateNextDimNumber,
  formatDimensionLabel,
  resolveSpecForNodeParam,
} from '../annotations/specDimensions'
import { deepClone, getActiveArtboard, nextUid } from './operations'
import { validateSpecRange } from './wave2Handlers'
import type { CommandResult, SemanticCommand } from './types'

export function ensureDimensionGroup(
  doc: ProfileDocument,
  id: string,
  name: string,
  color = '#2563eb',
  visible = true,
): DimensionGroup {
  if (!doc.dimensionGroups) doc.dimensionGroups = []
  const existing = doc.dimensionGroups.find((g) => g.id === id)
  if (existing) return existing
  const grp: DimensionGroup = {
    id,
    name: name.trim() || id,
    visible,
    color,
    order: doc.dimensionGroups.length,
  }
  doc.dimensionGroups.push(grp)
  return grp
}

export function refreshDimensionNodeLabel(doc: ProfileDocument, dim: DimensionNode): void {
  if (dim.manualLabelText) return
  if (dim.status === 'detached') {
    dim.label = formatDimensionLabel(dim, null)
    return
  }
  if (dim.autoSync === false || !dim.targetNodeId || !dim.targetParam) return
  const target = doc.nodes[dim.targetNodeId]
  if (!target) {
    dim.status = 'detached'
    dim.statusReason = '找不到綁定目標'
    dim.label = formatDimensionLabel(dim, null)
    return
  }
  const resolved = resolveSpecForNodeParam(target, dim.targetParam, dim.featureKind)
  if (resolved.spec || resolved.fallbackText) {
    dim.status = 'ok'
    dim.statusReason = undefined
    dim.label = formatDimensionLabel(dim, resolved.spec, resolved.fallbackText)
  } else {
    dim.status = 'missing_spec'
    dim.label = formatDimensionLabel(dim, null)
  }
}

export function assignUniqueNumbersToClonedDimensions(
  doc: ProfileDocument,
  artboardId: string,
  clonedIds: string[],
): void {
  const ab = getActiveArtboard(doc, artboardId)
  const cloneSet = new Set(clonedIds)
  const existingNums = new Set<string>()
  for (const nid of ab.nodeIds) {
    if (cloneSet.has(nid)) continue
    const n = doc.nodes[nid]
    if (n?.type === 'dimension' && n.dimNumber) existingNums.add(n.dimNumber.trim())
  }
  for (const cid of clonedIds) {
    const n = doc.nodes[cid]
    if (!n || n.type !== 'dimension' || !n.dimNumber) continue
    if (existingNums.has(n.dimNumber.trim())) {
      const nextNum = allocateNextDimNumber(doc, ab.id, existingNums)
      n.dimNumber = nextNum
      n.manualNumber = false
      if (!n.manualLabelText) refreshDimensionNodeLabel(doc, n)
    } else {
      existingNums.add(n.dimNumber.trim())
    }
  }
}

export function applyDimensionCommand(
  doc: ProfileDocument,
  cmd: SemanticCommand,
  provenance: ProvenanceSource,
): CommandResult | null {
  if (cmd.type === 'dim_group.create') {
    if (!doc.dimensionGroups) doc.dimensionGroups = []
    const id = cmd.id?.trim() || nextUid('dg')
    if (doc.dimensionGroups.some((g) => g.id === id)) {
      return { ok: false, code: 'DUPLICATE_ID', reason: `標線群組 ${id} 已存在`, targetId: id }
    }
    const name = cmd.name.trim()
    if (!name) return { ok: false, code: 'INVALID_COMMAND', reason: '標線群組名稱不可為空白' }
    const presetColor = DEFAULT_DIMENSION_GROUP_PRESETS[doc.dimensionGroups.length % DEFAULT_DIMENSION_GROUP_PRESETS.length]?.color ?? '#2563eb'
    doc.dimensionGroups.push({
      id,
      name,
      visible: cmd.visible !== false,
      color: cmd.color || presetColor,
      order: doc.dimensionGroups.length,
    })
    return { ok: true, createdIds: [id] }
  }

  if (cmd.type === 'dim_group.update') {
    const grp = (doc.dimensionGroups ?? []).find((g) => g.id === cmd.id)
    if (!grp) return { ok: false, code: 'NOT_FOUND', reason: `找不到標線群組 ${cmd.id}`, targetId: cmd.id }
    if (cmd.name !== undefined && cmd.name.trim()) grp.name = cmd.name.trim()
    if (cmd.color !== undefined) grp.color = cmd.color
    if (cmd.visible !== undefined) grp.visible = cmd.visible
    return { ok: true, affectedIds: [grp.id] }
  }

  if (cmd.type === 'dim_group.delete') {
    const groups = doc.dimensionGroups ?? []
    const idx = groups.findIndex((g) => g.id === cmd.id)
    if (idx < 0) return { ok: false, code: 'NOT_FOUND', reason: `找不到標線群組 ${cmd.id}`, targetId: cmd.id }
    const reassign = cmd.reassignToGroupId ?? null
    if (reassign && !groups.some((g) => g.id === reassign)) {
      return { ok: false, code: 'NOT_FOUND', reason: `找不到目標群組 ${reassign}`, targetId: reassign }
    }
    groups.splice(idx, 1)
    const affected: string[] = [cmd.id]
    for (const node of Object.values(doc.nodes)) {
      if (node.type === 'dimension' && node.dimGroupId === cmd.id) {
        node.dimGroupId = reassign
        affected.push(node.id)
      }
    }
    return { ok: true, affectedIds: affected }
  }

  if (cmd.type === 'dim_group.set_visibility') {
    const groups = doc.dimensionGroups ?? []
    const affected: string[] = []
    for (const [gid, vis] of Object.entries(cmd.visibility)) {
      const grp = groups.find((g) => g.id === gid)
      if (!grp) continue
      grp.visible = Boolean(vis)
      affected.push(gid)
    }
    return { ok: true, affectedIds: affected }
  }

  if (cmd.type === 'dim.assign_group') {
    if (cmd.dimGroupId && !(doc.dimensionGroups ?? []).some((g) => g.id === cmd.dimGroupId)) {
      return { ok: false, code: 'NOT_FOUND', reason: `找不到標線群組 ${cmd.dimGroupId}`, targetId: cmd.dimGroupId }
    }
    const affected: string[] = []
    for (const id of cmd.ids) {
      const n = doc.nodes[id]
      if (!n || n.type !== 'dimension') continue
      if (n.locked) return { ok: false, code: 'LOCKED', reason: `標線「${n.name}」已鎖定`, targetId: n.id }
      n.dimGroupId = cmd.dimGroupId
      affected.push(n.id)
    }
    return { ok: true, affectedIds: affected }
  }

  if (cmd.type === 'dim.auto_generate') {
    const ab = getActiveArtboard(doc, cmd.artboardId)
    const preview = generateAutoDimensionCandidates(doc, {
      artboardId: ab.id,
      selectedIds: cmd.targetIds,
      includeMissingSpec: cmd.includeMissingSpec !== false,
    })
    const keyFilter = cmd.candidateKeys ? new Set(cmd.candidateKeys) : null
    const chosen = preview.candidates.filter(
      (c) => c.state !== 'existing' && (!keyFilter || keyFilter.has(c.autoKey)),
    )
    if (!chosen.length) {
      return { ok: true, createdIds: [], warnings: ['沒有需要新增的標線候選（既有標線已去重保留）'] }
    }
    const subCmds = buildAutoDimensionCommands(doc, chosen, {
      artboardId: ab.id,
      overrideSpecs: cmd.overrideSpecs,
      overrideGroupId: cmd.defaultGroupId,
    })
    const createdIds: string[] = []
    const affectedIds: string[] = []
    for (const sub of subCmds) {
      if (sub.type === 'dim_group.create') {
        ensureDimensionGroup(doc, sub.id || nextUid('dg'), sub.name, sub.color, sub.visible)
      } else if (sub.type === 'spec.set' && sub.spec) {
        const target = doc.nodes[sub.nodeId]
        if (!target || target.locked) continue
        const err = validateSpecRange(sub.spec)
        if (err) return { ok: false, code: 'SPEC_RANGE_INVALID', reason: err, targetId: sub.nodeId }
        const prevSpec = target.specs?.[sub.paramKey]
        target.specs = {
          ...(target.specs ?? {}),
          [sub.paramKey]: {
            ...deepClone(sub.spec),
            measurement: prevSpec?.measurement ? deepClone(prevSpec.measurement) : undefined,
            measurements: prevSpec?.measurements ? deepClone(prevSpec.measurements) : undefined,
            provenance: { source: provenance, updatedAt: new Date().toISOString() },
          },
        }
        affectedIds.push(target.id)
      } else if (sub.type === 'node.add') {
        const node = deepClone(sub.node)
        node.provenance = { source: provenance, updatedAt: new Date().toISOString() }
        doc.nodes[node.id] = node
        ab.nodeIds.push(node.id)
        createdIds.push(node.id)
      }
    }
    return { ok: true, createdIds, affectedIds }
  }

  if (cmd.type === 'spec.add_measurement') {
    const node = doc.nodes[cmd.nodeId]
    if (!node) return { ok: false, code: 'NOT_FOUND', reason: `找不到節點 ${cmd.nodeId}`, targetId: cmd.nodeId }
    if (node.locked) return { ok: false, code: 'LOCKED', reason: `節點「${node.name}」已鎖定`, targetId: node.id }
    const spec = node.specs?.[cmd.paramKey]
    if (!spec) {
      return { ok: false, code: 'NOT_FOUND', reason: `節點「${node.name}」尚未設定 ${cmd.paramKey} 設計規格，無法掛載實測對照`, targetId: node.id }
    }
    const m = cmd.measurement
    if (!Number.isFinite(m.value) || m.value <= 0) {
      return { ok: false, code: 'SPEC_RANGE_INVALID', reason: '外部實測數值必須為有限正數', targetId: node.id }
    }
    const id = m.id?.trim() || nextUid('meas')
    const entry = {
      ...deepClone(m),
      id,
      calibrated: m.calibrated !== false,
      source: m.source.trim() || '外部實測',
      location: m.location?.trim() || undefined,
      recordedAt: m.recordedAt ?? new Date().toISOString(),
    }
    // Passive append ONLY — never overwrites nominal/min/max design truth!
    spec.measurements = [...(spec.measurements ?? []), entry]
    return { ok: true, createdIds: [id], affectedIds: [node.id] }
  }

  if (cmd.type === 'spec.remove_measurement') {
    const node = doc.nodes[cmd.nodeId]
    if (!node) return { ok: false, code: 'NOT_FOUND', reason: `找不到節點 ${cmd.nodeId}`, targetId: cmd.nodeId }
    if (node.locked) return { ok: false, code: 'LOCKED', reason: `節點「${node.name}」已鎖定`, targetId: node.id }
    const spec = node.specs?.[cmd.paramKey]
    if (!spec) return { ok: false, code: 'NOT_FOUND', reason: `找不到規格 ${cmd.paramKey}`, targetId: node.id }
    if (cmd.measurementId === `legacy_${node.id}_${cmd.paramKey}`) {
      delete spec.measurement
      return { ok: true, affectedIds: [node.id] }
    }
    const before = spec.measurements?.length ?? 0
    spec.measurements = (spec.measurements ?? []).filter((m) => m.id !== cmd.measurementId)
    if (spec.measurements.length === before) {
      return { ok: false, code: 'NOT_FOUND', reason: `找不到實測紀錄 ${cmd.measurementId}`, targetId: cmd.measurementId }
    }
    return { ok: true, affectedIds: [node.id] }
  }

  return null
}
