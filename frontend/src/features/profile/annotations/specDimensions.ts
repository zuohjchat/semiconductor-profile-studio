import type {
  Artboard,
  DimensionFeatureKind,
  DimensionGroup,
  DimensionLocation,
  DimensionNode,
  EngineeringSpec,
  ProfileDocument,
  ProfileNode,
} from '../document/types'
import { computeFeatureEndpoints, type FeatureEndpoints } from './dimensionGeometry'

export { computeFeatureEndpoints, type FeatureEndpoints }

export const DEFAULT_DIMENSION_GROUP_PRESETS: Array<{ id: string; name: string; color: string }> = [
  { id: 'dg_trench', name: 'Trench Geometry', color: '#2563eb' },
  { id: 'dg_oxide', name: 'Oxide Thickness', color: '#0d9488' },
  { id: 'dg_layer', name: 'Layer Thickness', color: '#7c3aed' },
  { id: 'dg_implant', name: 'Implant Profile', color: '#d97706' },
  { id: 'dg_pitch', name: 'Cell Pitch & Spacing', color: '#dc2626' },
  { id: 'dg_contact', name: 'Contact', color: '#475569' },
]

export function defaultGroupKeyForFeature(kind: DimensionFeatureKind): string {
  if (kind === 'trench_sidewall_oxide' || kind === 'trench_bottom_oxide') return 'dg_oxide'
  if (kind === 'layer_thickness') return 'dg_layer'
  if (kind === 'implant_depth' || kind === 'implant_width') return 'dg_implant'
  if (kind === 'pitch' || kind === 'spacing') return 'dg_pitch'
  return 'dg_trench'
}

export function isDimensionVisible(doc: ProfileDocument, node: ProfileNode): boolean {
  if (!node.visible) return false
  if (node.type !== 'dimension') return true
  if (!node.dimGroupId) return true
  const grp = (doc.dimensionGroups ?? []).find((g) => g.id === node.dimGroupId)
  return grp ? grp.visible !== false : true
}

export function getDimensionGroup(doc: ProfileDocument, groupId?: string | null): DimensionGroup | undefined {
  if (!groupId) return undefined
  return (doc.dimensionGroups ?? []).find((g) => g.id === groupId)
}

export function formatSpecWithPrecision(
  spec: Pick<EngineeringSpec, 'nominal' | 'min' | 'max' | 'unit'>,
  precision?: number,
): string {
  const u = spec.unit === 'um' ? 'μm' : spec.unit === 'A' ? 'Å' : spec.unit === 'deg' ? '°' : spec.unit === 'ratio' ? '' : spec.unit
  const fmt = (n: number) => {
    if (precision !== undefined && Number.isInteger(precision) && precision >= 0 && precision <= 4) {
      return n.toFixed(precision)
    }
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)))
  }
  if (spec.nominal !== undefined && spec.min !== undefined && spec.max !== undefined) {
    const plus = Number((spec.max - spec.nominal).toFixed(4))
    const minus = Number((spec.nominal - spec.min).toFixed(4))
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

export function formatDimensionLabel(dim: DimensionNode, spec?: EngineeringSpec | null, fallbackText?: string): string {
  const valueText = spec ? formatSpecWithPrecision(spec, dim.precision) : (fallbackText ?? '')
  const namePart = dim.showName !== false && dim.displayName?.trim() ? dim.displayName.trim() : ''
  const numPart = dim.dimNumber?.trim() ? `[${dim.dimNumber.trim()}] ` : ''
  if (dim.status === 'detached') {
    const base = namePart || dim.name || '標線'
    return `${numPart}[已失聯] ${base}`.trim()
  }
  if (!valueText) {
    const base = namePart || dim.name || '待補規格'
    return `${numPart}${base} (待補規格)`.trim()
  }
  return namePart ? `${numPart}${namePart}: ${valueText}` : `${numPart}${valueText}`
}

export function allocateNextDimNumber(
  doc: ProfileDocument,
  artboardId: string,
  extraUsed: Set<string> = new Set(),
): string {
  const ab = doc.artboards.find((a) => a.id === artboardId)
  const usedNums = new Set<number>()
  const usedStrings = new Set<string>(extraUsed)
  for (const nid of ab?.nodeIds ?? []) {
    const n = doc.nodes[nid]
    if (n?.type === 'dimension' && n.dimNumber) {
      usedStrings.add(n.dimNumber.trim())
      const m = /^D(\d+)$/i.exec(n.dimNumber.trim())
      if (m) usedNums.add(Number(m[1]))
    }
  }
  for (const s of extraUsed) {
    const m = /^D(\d+)$/i.exec(s.trim())
    if (m) usedNums.add(Number(m[1]))
  }
  let idx = 1
  while (usedNums.has(idx) || usedStrings.has(`D${idx}`)) idx++
  const allocated = `D${idx}`
  extraUsed.add(allocated)
  return allocated
}

export function buildAutoDimKey(
  targetNodeId: string,
  featureKind: DimensionFeatureKind,
  location: DimensionLocation,
  secondaryTargetNodeId?: string,
): string {
  return `${targetNodeId}:${secondaryTargetNodeId ?? ''}:${featureKind}:${location}`
}

export function resolveSpecForNodeParam(
  node: ProfileNode,
  paramKey?: string,
  featureKind?: DimensionFeatureKind,
): { spec: EngineeringSpec | null; fallbackText?: string } {
  if (paramKey && node.specs?.[paramKey]) {
    return { spec: node.specs[paramKey] }
  }
  // Fallback aliases for trench bottom/sidewall oxide or layer physicalSpec
  if (node.type === 'trench' && (featureKind === 'trench_bottom_oxide' || paramKey === 'bottomOxideThick')) {
    if (node.specs?.bottomOxideThick) return { spec: node.specs.bottomOxideThick }
    if (node.specs?.oxideThick) return { spec: node.specs.oxideThick }
  }
  if (node.type === 'trench' && (featureKind === 'trench_sidewall_oxide' || paramKey === 'sidewallOxide')) {
    if (node.specs?.sidewallOxide) return { spec: node.specs.sidewallOxide }
    if (node.specs?.oxideThick) return { spec: node.specs.oxideThick }
  }
  if (node.type === 'layer' && (paramKey === 'thickness' || featureKind === 'layer_thickness')) {
    if (node.specs?.thickness) return { spec: node.specs.thickness }
    if (node.physicalSpec?.trim()) return { spec: null, fallbackText: node.physicalSpec.trim() }
  }
  if (node.type === 'implant' && (paramKey === 'depth' || paramKey === 'height')) {
    if (node.specs?.depth) return { spec: node.specs.depth }
    if (node.specs?.height) return { spec: node.specs.height }
  }
  return { spec: null }
}

/**
 * Recompute geometry endpoints and labels for all dimensions bound to any of `changedNodeIds`.
 * Preserves manual label offset (shifted by midpoint delta), manual label text, and stable numbering.
 */
export function syncDimensionsForNodes(doc: ProfileDocument, changedNodeIds: Iterable<string>): string[] {
  const changed = new Set(changedNodeIds)
  if (!changed.size) return []
  const updated: string[] = []

  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'dimension') continue
    const hitsPrimary = Boolean(node.targetNodeId && changed.has(node.targetNodeId))
    const hitsSecondary = Boolean(node.secondaryTargetNodeId && changed.has(node.secondaryTargetNodeId))
    if (!hitsPrimary && !hitsSecondary) continue

    const target = node.targetNodeId ? doc.nodes[node.targetNodeId] : undefined
    const secondary = node.secondaryTargetNodeId ? doc.nodes[node.secondaryTargetNodeId] : undefined
    if (!target || (node.secondaryTargetNodeId && !secondary)) continue

    // Check bottom oxide validity on trench
    if (node.featureKind === 'trench_bottom_oxide' && target.type === 'trench' && (target.bottomEtch || target.oxideThick <= 0)) {
      node.status = 'detached'
      node.statusReason = '底部氧化膜已移除'
      if (!node.manualLabelText) node.label = formatDimensionLabel(node, null)
      updated.push(node.id)
      continue
    }
    if (node.featureKind === 'trench_sidewall_oxide' && target.type === 'trench' && target.oxideThick <= 0) {
      node.status = 'detached'
      node.statusReason = '側壁氧化膜厚度為 0'
      if (!node.manualLabelText) node.label = formatDimensionLabel(node, null)
      updated.push(node.id)
      continue
    }

    if (node.featureKind && node.featureKind !== 'manual') {
      const prevMidX = (node.x1 + node.x2) / 2
      const prevMidY = (node.y1 + node.y2) / 2
      const ep = computeFeatureEndpoints(target, node.featureKind, node.location ?? 'center', secondary)
      if (ep) {
        node.x1 = Number(ep.x1.toFixed(2))
        node.y1 = Number(ep.y1.toFixed(2))
        node.x2 = Number(ep.x2.toFixed(2))
        node.y2 = Number(ep.y2.toFixed(2))
        const nextMidX = (node.x1 + node.x2) / 2
        const nextMidY = (node.y1 + node.y2) / 2
        if (node.manualLabelPos && node.labelX !== undefined && node.labelY !== undefined) {
          node.labelX = Number((node.labelX + (nextMidX - prevMidX)).toFixed(2))
          node.labelY = Number((node.labelY + (nextMidY - prevMidY)).toFixed(2))
        } else if (!node.manualLabelPos) {
          node.labelX = Number(ep.defaultLabelX.toFixed(2))
          node.labelY = Number(ep.defaultLabelY.toFixed(2))
        }
        updated.push(node.id)
      }
    }

    if (node.autoSync !== false && node.targetParam) {
      const resolved = resolveSpecForNodeParam(target, node.targetParam, node.featureKind)
      if (resolved.spec || resolved.fallbackText) {
        node.status = 'ok'
        node.statusReason = undefined
        if (!node.manualLabelText) {
          node.label = formatDimensionLabel(node, resolved.spec, resolved.fallbackText)
        }
      }
    }
  }
  return updated
}

export function syncDimensionsForSpecChange(
  doc: ProfileDocument,
  nodeId: string,
  paramKey: string,
  spec: EngineeringSpec | null,
): string[] {
  const updated: string[] = []
  const target = doc.nodes[nodeId]
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'dimension' || node.targetNodeId !== nodeId) continue
    const matchesParam =
      node.targetParam === paramKey ||
      (paramKey === 'oxideThick' && (node.featureKind === 'trench_sidewall_oxide' || node.featureKind === 'trench_bottom_oxide') && !target?.specs?.[node.targetParam ?? ''])
    if (!matchesParam) continue
    if (spec === null) {
      node.status = 'missing_spec'
      node.statusReason = '工程規格已解除'
      if (!node.manualLabelText) {
        node.label = formatDimensionLabel(node, null)
      }
      updated.push(node.id)
    } else if (node.autoSync !== false) {
      node.status = 'ok'
      node.statusReason = undefined
      if (!node.manualLabelText) {
        // Legacy DimensionNode without displayName/dimNumber keeps exact formatSpecLabel output for backward compatibility
        if (!node.dimNumber && !node.displayName && !node.featureKind) {
          node.label = formatSpecWithPrecision(spec, node.precision)
        } else {
          node.label = formatDimensionLabel(node, spec)
        }
      }
      updated.push(node.id)
    }
  }
  return updated
}

export function detachDimensionsForRemovedTargets(
  doc: ProfileDocument,
  removedIds: Iterable<string>,
  reason = '目標結構已刪除',
): string[] {
  const removed = new Set(removedIds)
  if (!removed.size) return []
  const updated: string[] = []
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'dimension') continue
    const hitPrimary = Boolean(node.targetNodeId && removed.has(node.targetNodeId))
    const hitSecondary = Boolean(node.secondaryTargetNodeId && removed.has(node.secondaryTargetNodeId))
    if (!hitPrimary && !hitSecondary) continue
    if (hitPrimary) node.targetNodeId = undefined
    if (hitSecondary) node.secondaryTargetNodeId = undefined
    node.status = 'detached'
    node.statusReason = reason
    if (!node.manualLabelText) {
      node.label = formatDimensionLabel(node, null)
    }
    updated.push(node.id)
  }
  return updated
}

export function detachParametricDimensionsOnConvert(doc: ProfileDocument, nodeId: string): string[] {
  const updated: string[] = []
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'dimension' || node.targetNodeId !== nodeId) continue
    if (node.featureKind && node.featureKind !== 'manual') {
      node.status = 'detached'
      node.statusReason = '目標已轉為自由路徑，無法自動追蹤參數幾何'
      if (!node.manualLabelText) {
        node.label = formatDimensionLabel(node, null)
      }
      updated.push(node.id)
    }
  }
  return updated
}

/**
 * Resolve collisions among non-manual dimension label pills so initial placement is legible.
 * Never moves labels with manualLabelPos === true.
 */
export function resolveInitialLabelCollisions(dims: DimensionNode[], ab: Artboard): void {
  const placed: Array<{ x: number; y: number; w: number; h: number }> = []
  const pillW = (d: DimensionNode) => Math.max(72, d.label.length * 6.5 + 16)
  const pillH = 20

  // First record fixed/manual labels so auto-placed ones avoid them
  for (const d of dims) {
    if (d.manualLabelPos) {
      const lx = d.labelX ?? (d.x1 + d.x2) / 2
      const ly = d.labelY ?? (d.y1 + d.y2) / 2
      placed.push({ x: lx - pillW(d) / 2, y: ly - pillH / 2, w: pillW(d), h: pillH })
    }
  }

  for (const d of dims) {
    if (d.manualLabelPos) continue
    let lx = d.labelX ?? (d.x1 + d.x2) / 2
    let ly = d.labelY ?? (d.y1 + d.y2) / 2
    const w = pillW(d)
    const isHorizontal = Math.abs(d.x2 - d.x1) >= Math.abs(d.y2 - d.y1)
    for (let attempt = 0; attempt < 12; attempt++) {
      const box = { x: lx - w / 2, y: ly - pillH / 2, w, h: pillH }
      const overlaps = placed.some(
        (p) => box.x < p.x + p.w + 4 && box.x + box.w + 4 > p.x && box.y < p.y + p.h + 3 && box.y + box.h + 3 > p.y,
      )
      if (!overlaps) break
      if (isHorizontal) {
        ly += attempt % 2 === 0 ? -22 : 22
      } else {
        ly += 22
      }
    }
    lx = Math.max(w / 2 + 6, Math.min(ab.width - w / 2 - 6, lx))
    ly = Math.max(28, Math.min(ab.height - 14, ly))
    d.labelX = Number(lx.toFixed(2))
    d.labelY = Number(ly.toFixed(2))
    placed.push({ x: lx - w / 2, y: ly - pillH / 2, w, h: pillH })
  }
}
