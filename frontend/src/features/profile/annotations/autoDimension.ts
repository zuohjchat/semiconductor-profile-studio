import type {
  Artboard,
  DimensionFeatureKind,
  DimensionLocation,
  DimensionNode,
  EngineeringSpec,
  ProfileDocument,
  ProfileNode,
  SpecUnit,
  TrenchNode,
} from '../document/types'
import type { SemanticCommand } from '../commands/types'
import { expandWithGroupDescendants } from '../commands/cloneHelper'
import { getActiveArtboard, getNodeBounds, nextUid } from '../commands/operations'
import {
  DEFAULT_DIMENSION_GROUP_PRESETS,
  allocateNextDimNumber,
  buildAutoDimKey,
  computeFeatureEndpoints,
  defaultGroupKeyForFeature,
  formatDimensionLabel,
  resolveInitialLabelCollisions,
  resolveSpecForNodeParam,
} from './specDimensions'
import { transform as refTransform } from '../document/sem'

export interface AutoDimensionCandidate {
  autoKey: string
  targetNodeId: string
  secondaryTargetNodeId?: string
  targetName: string
  featureKind: DimensionFeatureKind
  location: DimensionLocation
  targetParam: string
  displayName: string
  groupId: string
  groupName: string
  x1: number
  y1: number
  x2: number
  y2: number
  labelX: number
  labelY: number
  spec: EngineeringSpec | null
  fallbackText?: string
  calibratedValue?: { value: number; unit: SpecUnit }
  state: 'new' | 'existing' | 'ambiguous'
  status: 'ok' | 'missing_spec' | 'needs_anchor'
  existingDimId?: string
  reason?: string
  previewLabel: string
}

export interface AutoDimensionPreview {
  artboardId: string
  artboardName: string
  scope: 'selection' | 'artboard'
  scopeLabel: string
  candidates: AutoDimensionCandidate[]
  newCount: number
  existingCount: number
  ambiguousCount: number
}

export interface AutoDimensionOptions {
  artboardId?: string
  selectedIds?: string[]
  includeMissingSpec?: boolean
}

const STRUCTURAL_TYPES = new Set(['layer', 'trench', 'branch', 'implant', 'path'])
const ANGLE_FEATURES = new Set<DimensionFeatureKind>(['trench_taper_angle', 'branch_angle'])

function isCalibrationReliable(ab: Artboard): boolean {
  if (ab.scaleMode !== 'calibrated' || !ab.calibration || !(ab.calibration.pxPerUm > 0)) return false
  if (ab.styleOverrides?.nonUniformHint) return false
  if (ab.referenceImage) {
    if (ab.referenceImage.distorted) return false
    if (ab.referenceImage.pixelWidth && ab.referenceImage.pixelHeight && !refTransform(ab.referenceImage).reliable) {
      return false
    }
  }
  return true
}

function pxToCalibratedLength(ab: Artboard, px: number): { value: number; unit: SpecUnit } | undefined {
  if (!isCalibrationReliable(ab) || !ab.calibration || !(px > 0) || !Number.isFinite(px)) return undefined
  const um = px / ab.calibration.pxPerUm
  if (ab.calibration.unit === 'nm' || um < 0.2) {
    return { value: Number((um * 1000).toFixed(1)), unit: 'nm' }
  }
  return { value: Number(um.toFixed(3)), unit: 'um' }
}

function getCalibratedFeatureValue(
  ab: Artboard,
  node: ProfileNode,
  featureKind: DimensionFeatureKind,
  secondary?: ProfileNode,
): { value: number; unit: SpecUnit } | undefined {
  if (featureKind === 'manual') return undefined
  if (!isCalibrationReliable(ab)) return undefined

  // Angle features: NEVER convert visual line pixel lengths into length units!
  if (ANGLE_FEATURES.has(featureKind)) {
    if (featureKind === 'trench_taper_angle' && node.type === 'trench') {
      if (!(node.h > 0) || !(node.taper >= 0) || !Number.isFinite(node.h) || !Number.isFinite(node.taper)) return undefined
      const deg = Math.atan2(node.h, node.taper) * (180 / Math.PI)
      return Number.isFinite(deg) ? { value: Number(deg.toFixed(2)), unit: 'deg' } : undefined
    }
    if (featureKind === 'branch_angle' && node.type === 'branch') {
      return Number.isFinite(node.angleDeg) ? { value: Number(node.angleDeg.toFixed(2)), unit: 'deg' } : undefined
    }
    return undefined
  }

  // Length features: derive ONLY from true underlying node geometry, never clamped visual leader handles.
  let rawPx: number | undefined
  if (featureKind === 'layer_thickness' && node.type === 'layer') {
    if (node.thin) return undefined // Thin layers may use visual exaggeration
    rawPx = node.h
  } else if (node.type === 'trench') {
    if (featureKind === 'trench_depth') rawPx = node.h
    else if (featureKind === 'trench_top_width') rawPx = node.w
    else if (featureKind === 'trench_bottom_width') rawPx = node.w - 2 * node.taper
    else if (featureKind === 'trench_radius') rawPx = node.radius
    else if (featureKind === 'trench_sidewall_oxide' || featureKind === 'trench_bottom_oxide') rawPx = node.oxideThick
  } else if (node.type === 'implant') {
    if (featureKind === 'implant_depth') rawPx = node.h
    else if (featureKind === 'implant_width') rawPx = node.w
  } else if (node.type === 'branch' && featureKind === 'branch_length') {
    rawPx = node.length
  }

  if ((featureKind === 'pitch' || featureKind === 'spacing') && secondary) {
    const ba = getNodeBounds(node)
    const bb = getNodeBounds(secondary)
    const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba]
    rawPx = featureKind === 'pitch'
      ? Math.abs((right.x + right.w / 2) - (left.x + left.w / 2))
      : right.x - (left.x + left.w)
  }

  if (rawPx === undefined || !(rawPx > 0)) return undefined
  return pxToCalibratedLength(ab, rawPx)
}

function findExistingDimension(
  doc: ProfileDocument,
  ab: Artboard,
  autoKey: string,
  targetNodeId: string,
  featureKind: DimensionFeatureKind,
  location: DimensionLocation,
  targetParam: string,
  secondaryTargetNodeId?: string,
): DimensionNode | undefined {
  for (const nid of ab.nodeIds) {
    const n = doc.nodes[nid]
    if (!n || n.type !== 'dimension') continue
    if (n.autoKey && n.autoKey === autoKey) return n
    if (
      n.targetNodeId === targetNodeId &&
      (n.secondaryTargetNodeId ?? undefined) === secondaryTargetNodeId &&
      n.featureKind === featureKind &&
      (n.location ?? 'center') === location
    ) {
      return n
    }
    // Match legacy bound dimension (targetNodeId + targetParam without featureKind)
    if (!n.featureKind && !secondaryTargetNodeId && n.targetNodeId === targetNodeId && n.targetParam === targetParam) {
      return n
    }
  }
  return undefined
}

function resolveGroupMeta(doc: ProfileDocument, featureKind: DimensionFeatureKind): { id: string; name: string } {
  const presetId = defaultGroupKeyForFeature(featureKind)
  const existing = (doc.dimensionGroups ?? []).find((g) => g.id === presetId)
  if (existing) return { id: existing.id, name: existing.name }
  const preset = DEFAULT_DIMENSION_GROUP_PRESETS.find((p) => p.id === presetId) ?? DEFAULT_DIMENSION_GROUP_PRESETS[0]
  return { id: preset.id, name: preset.name }
}

function pushCandidate(
  out: AutoDimensionCandidate[],
  doc: ProfileDocument,
  ab: Artboard,
  node: ProfileNode,
  featureKind: DimensionFeatureKind,
  location: DimensionLocation,
  targetParam: string,
  displayName: string,
  secondary?: ProfileNode,
  includeMissingSpec = true,
) {
  const ep = computeFeatureEndpoints(node, featureKind, location, secondary)
  if (!ep) return
  const autoKey = buildAutoDimKey(node.id, featureKind, location, secondary?.id)
  const existing = findExistingDimension(doc, ab, autoKey, node.id, featureKind, location, targetParam, secondary?.id)
  const resolved = resolveSpecForNodeParam(node, targetParam, featureKind)
  const calVal = !resolved.spec && !resolved.fallbackText ? getCalibratedFeatureValue(ab, node, featureKind, secondary) : undefined
  const effectiveSpec: EngineeringSpec | null =
    resolved.spec ?? (calVal ? { nominal: calVal.value, unit: calVal.unit } : null)
  const hasValue = Boolean(effectiveSpec || resolved.fallbackText)
  if (!hasValue && !includeMissingSpec && !existing) return

  const grp = resolveGroupMeta(doc, featureKind)
  const tempDim: DimensionNode = {
    id: 'preview',
    type: 'dimension',
    name: displayName,
    visible: true,
    locked: false,
    x1: ep.x1,
    y1: ep.y1,
    x2: ep.x2,
    y2: ep.y2,
    label: '',
    displayName,
    showName: true,
    status: hasValue ? 'ok' : 'missing_spec',
  }
  const previewLabel = formatDimensionLabel(tempDim, effectiveSpec, resolved.fallbackText)

  out.push({
    autoKey,
    targetNodeId: node.id,
    secondaryTargetNodeId: secondary?.id,
    targetName: secondary ? `${node.name} ↔ ${secondary.name}` : node.name,
    featureKind,
    location,
    targetParam,
    displayName,
    groupId: grp.id,
    groupName: grp.name,
    x1: Number(ep.x1.toFixed(2)),
    y1: Number(ep.y1.toFixed(2)),
    x2: Number(ep.x2.toFixed(2)),
    y2: Number(ep.y2.toFixed(2)),
    labelX: Number(ep.defaultLabelX.toFixed(2)),
    labelY: Number(ep.defaultLabelY.toFixed(2)),
    spec: resolved.spec,
    fallbackText: resolved.fallbackText,
    calibratedValue: calVal,
    state: existing ? 'existing' : 'new',
    status: hasValue ? 'ok' : 'missing_spec',
    existingDimId: existing?.id,
    reason: existing
      ? `已有標線 ${existing.dimNumber ? `[${existing.dimNumber}] ` : ''}${existing.name}（不會重複建立）`
      : hasValue
        ? (calVal ? '來自已校正等比例幾何推算（非設計標稱，不寫入規格）' : '來自節點工程規格')
        : '尚無工程規格值（可僅顯示名稱或於此補值，不以示意像素充數）',
    previewLabel,
  })
}

export function generateAutoDimensionCandidates(
  doc: ProfileDocument,
  opts: AutoDimensionOptions = {},
): AutoDimensionPreview {
  const ab = getActiveArtboard(doc, opts.artboardId)
  const includeMissing = opts.includeMissingSpec !== false
  const rawSel = (opts.selectedIds ?? []).filter((id) => ab.nodeIds.includes(id) && Boolean(doc.nodes[id]))
  const expandedSel = rawSel.length
    ? expandWithGroupDescendants(doc, rawSel).filter((n) => n.visible && STRUCTURAL_TYPES.has(n.type))
    : []

  const scope: 'selection' | 'artboard' = expandedSel.length > 0 ? 'selection' : 'artboard'
  const targets: ProfileNode[] =
    scope === 'selection'
      ? expandedSel
      : ab.nodeIds
          .map((id) => doc.nodes[id])
          .filter((n): n is ProfileNode => Boolean(n && n.visible && STRUCTURAL_TYPES.has(n.type)))

  const scopeLabel =
    scope === 'selection'
      ? `已選取 ${targets.length} 個結構（${targets.slice(0, 3).map((n) => n.name).join('、')}${targets.length > 3 ? '…' : ''}）`
      : `目前畫板「${ab.name}」全部可見結構（${targets.length} 個）`

  const candidates: AutoDimensionCandidate[] = []

  for (const node of targets) {
    if (node.type === 'layer') {
      pushCandidate(candidates, doc, ab, node, 'layer_thickness', 'right', 'thickness', `${node.name} 厚度`, undefined, includeMissing)
    } else if (node.type === 'trench') {
      pushCandidate(candidates, doc, ab, node, 'trench_depth', 'right', 'depth', `${node.name} 深度`, undefined, includeMissing)
      pushCandidate(candidates, doc, ab, node, 'trench_top_width', 'top', 'width', `${node.name} 上寬`, undefined, includeMissing)
      if (node.taper > 0 || node.specs?.bottomWidth) {
        pushCandidate(candidates, doc, ab, node, 'trench_bottom_width', 'bottom', 'bottomWidth', `${node.name} 底寬`, undefined, includeMissing)
      }
      if (node.radius > 0 && (node.specs?.radius || includeMissing)) {
        pushCandidate(candidates, doc, ab, node, 'trench_radius', 'bottom', 'radius', `${node.name} 底圓角`, undefined, includeMissing)
      }
      if (node.taper > 0 && (node.specs?.taperAngle || ab.scaleMode === 'calibrated')) {
        pushCandidate(candidates, doc, ab, node, 'trench_taper_angle', 'right', 'taperAngle', `${node.name} 側壁角`, undefined, includeMissing)
      }
      if (node.oxideThick > 0) {
        pushCandidate(candidates, doc, ab, node, 'trench_sidewall_oxide', 'left_sidewall', node.specs?.sidewallOxide ? 'sidewallOxide' : 'oxideThick', `${node.name} 側壁氧化厚`, undefined, includeMissing)
        if (!node.bottomEtch) {
          pushCandidate(candidates, doc, ab, node, 'trench_bottom_oxide', 'bottom', node.specs?.bottomOxideThick ? 'bottomOxideThick' : 'oxideThick', `${node.name} 底部氧化厚`, undefined, includeMissing)
        }
      }
      if (node.stepped) {
        const b = getNodeBounds(node)
        const grp = resolveGroupMeta(doc, 'trench_top_width')
        candidates.push({
          autoKey: buildAutoDimKey(node.id, 'manual', 'custom'),
          targetNodeId: node.id,
          targetName: node.name,
          featureKind: 'manual',
          location: 'custom',
          targetParam: 'steppedWidth',
          displayName: `${node.name} 階梯段寬度`,
          groupId: grp.id,
          groupName: grp.name,
          x1: b.x, y1: b.y + b.h * node.stepped.depthRatio,
          x2: b.x + b.w, y2: b.y + b.h * node.stepped.depthRatio,
          labelX: b.x + b.w / 2, y2Label: 0,
          labelY: b.y + b.h * node.stepped.depthRatio - 14,
          spec: node.specs?.steppedWidth ?? null,
          state: 'ambiguous',
          status: 'needs_anchor',
          reason: '階梯溝槽含多段寬度，建議手動指定量測端點或選擇對應段',
          previewLabel: `${node.name} 階梯寬度 (待指定端點)`,
        } as AutoDimensionCandidate)
      }
    } else if (node.type === 'implant') {
      pushCandidate(candidates, doc, ab, node, 'implant_depth', 'right', node.specs?.depth ? 'depth' : 'height', `${node.name} 深度`, undefined, includeMissing)
      pushCandidate(candidates, doc, ab, node, 'implant_width', 'bottom', 'width', `${node.name} 寬度`, undefined, includeMissing)
    } else if (node.type === 'branch') {
      pushCandidate(candidates, doc, ab, node, 'branch_length', 'center', 'length', `${node.name} 長度`, undefined, includeMissing)
      pushCandidate(candidates, doc, ab, node, 'branch_angle', 'center', 'angleDeg', `${node.name} 角度`, undefined, includeMissing)
    } else if (node.type === 'path') {
      const b = getNodeBounds(node)
      const grp = resolveGroupMeta(doc, 'manual')
      candidates.push({
        autoKey: buildAutoDimKey(node.id, 'manual', 'custom'),
        targetNodeId: node.id,
        targetName: node.name,
        featureKind: 'manual',
        location: 'custom',
        targetParam: 'custom',
        displayName: `${node.name} 自訂量測`,
        groupId: grp.id,
        groupName: grp.name,
        x1: b.x, y1: b.y - 12,
        x2: b.x + b.w, y2: b.y - 12,
        labelX: b.x + b.w / 2,
        labelY: b.y - 26,
        spec: null,
        state: 'ambiguous',
        status: 'needs_anchor',
        reason: '自由路徑無法唯一判斷量測特徵，請採用後手動拖曳端點並輸入工程規格',
        previewLabel: `${node.name} (手動端點)`,
      })
    }
  }

  // Pairwise Pitch & Spacing between trenches sorted left-to-right
  const trenches = targets.filter((n): n is TrenchNode => n.type === 'trench').sort((a, b) => a.x - b.x)
  for (let i = 0; i < trenches.length - 1; i++) {
    const a = trenches[i]
    const b = trenches[i + 1]
    if (b.x > a.x + a.w + 4) {
      pushCandidate(candidates, doc, ab, a, 'pitch', 'between', 'pitch', 'Cell Pitch', b, includeMissing)
      pushCandidate(candidates, doc, ab, a, 'spacing', 'between', 'spacing', 'Trench 間距', b, includeMissing)
    }
  }

  return {
    artboardId: ab.id,
    artboardName: ab.name,
    scope,
    scopeLabel,
    candidates,
    newCount: candidates.filter((c) => c.state === 'new').length,
    existingCount: candidates.filter((c) => c.state === 'existing').length,
    ambiguousCount: candidates.filter((c) => c.state === 'ambiguous').length,
  }
}

export interface BuildAutoDimOptions {
  artboardId?: string
  overrideSpecs?: Record<string, EngineeringSpec>
  overrideGroupId?: string | null
}

/**
 * Convert selected AutoDimensionCandidates into a single atomic SemanticCommand[] batch.
 * Creates missing DimensionGroups automatically, assigns stable unique D# numbers,
 * and applies collision-avoiding initial label positions.
 */
export function buildAutoDimensionCommands(
  doc: ProfileDocument,
  selectedCandidates: AutoDimensionCandidate[],
  opts: BuildAutoDimOptions = {},
): SemanticCommand[] {
  const ab = getActiveArtboard(doc, opts.artboardId)
  const cmds: SemanticCommand[] = []
  const existingGroupIds = new Set((doc.dimensionGroups ?? []).map((g) => g.id))
  const createdGroupIds = new Set<string>()
  const usedNumbers = new Set<string>()

  // Collect existing dimensions on artboard so new labels avoid colliding with them too
  const existingDims: DimensionNode[] = ab.nodeIds
    .map((id) => doc.nodes[id])
    .filter((n): n is DimensionNode => Boolean(n && n.type === 'dimension'))

  const newDims: DimensionNode[] = []

  for (const c of selectedCandidates) {
    if (c.state === 'existing') continue
    const groupId = opts.overrideGroupId ?? c.groupId
    if (groupId && !existingGroupIds.has(groupId) && !createdGroupIds.has(groupId)) {
      const preset = DEFAULT_DIMENSION_GROUP_PRESETS.find((p) => p.id === groupId)
      cmds.push({
        type: 'dim_group.create',
        id: groupId,
        name: preset?.name ?? c.groupName,
        color: preset?.color ?? '#2563eb',
        visible: true,
      })
      createdGroupIds.add(groupId)
    }

    const overrideSpec = opts.overrideSpecs?.[c.autoKey]
    if (overrideSpec && c.targetParam && c.targetParam !== 'custom') {
      cmds.push({
        type: 'spec.set',
        nodeId: c.targetNodeId,
        paramKey: c.targetParam,
        spec: overrideSpec,
      })
    }

    const effectiveSpec = overrideSpec ?? c.spec ?? (c.calibratedValue ? { nominal: c.calibratedValue.value, unit: c.calibratedValue.unit } : null)
    const dimNumber = allocateNextDimNumber(doc, ab.id, usedNumbers)
    const status = c.state === 'ambiguous' && !overrideSpec ? 'needs_anchor' : (effectiveSpec || c.fallbackText ? 'ok' : 'missing_spec')
    const dimNode: DimensionNode = {
      id: nextUid('dm'),
      type: 'dimension',
      name: `${dimNumber} ${c.displayName}`,
      visible: true,
      locked: false,
      x1: c.x1,
      y1: c.y1,
      x2: c.x2,
      y2: c.y2,
      label: '',
      targetNodeId: c.targetNodeId,
      secondaryTargetNodeId: c.secondaryTargetNodeId,
      targetParam: c.targetParam,
      featureKind: c.featureKind,
      location: c.location,
      autoSync: true,
      dimNumber,
      manualNumber: false,
      dimGroupId: groupId ?? null,
      labelX: c.labelX,
      labelY: c.labelY,
      manualLabelPos: false,
      manualLabelText: false,
      displayName: c.displayName,
      showName: true,
      status,
      statusReason: status === 'missing_spec' ? '尚無工程規格值' : status === 'needs_anchor' ? '請確認量測端點' : undefined,
      autoKey: c.autoKey,
      roleTag: c.groupName,
    }
    dimNode.label = formatDimensionLabel(dimNode, effectiveSpec, c.fallbackText)
    newDims.push(dimNode)
  }

  // Run initial collision avoidance across existing + new dimensions (existing manual labels stay fixed)
  const combined = [
    ...existingDims.map((d) => ({ ...d, manualLabelPos: true })),
    ...newDims,
  ]
  resolveInitialLabelCollisions(combined, ab)

  for (const dimNode of newDims) {
    cmds.push({ type: 'node.add', node: dimNode, artboardId: ab.id })
  }

  return cmds
}
