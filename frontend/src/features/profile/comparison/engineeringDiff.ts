import { getNodeBounds } from '../commands/operations'
import { areUnitsCompatible, convertUnitValue } from '../commands/wave2Handlers'
import { formatPreciseNumber } from '../document/sem'
import type { Artboard, ProfileNode, SpecUnit } from '../document/types'
import type { StepCheckpointSnapshot } from '../process/types'
import type { EngineeringDiffItem, NodeDiffEntry, NodeDiffStatus, SpecChangeKind } from './types'

function cleanFloat(n: number): number {
  if (Math.abs(n) < 1e-12) return 0
  return Number(n.toPrecision(12))
}

export function unitGlyph(u: SpecUnit): string {
  return u === 'um' ? 'μm' : u === 'A' ? 'Å' : u === 'deg' ? '°' : u === 'ratio' ? '' : u
}

export function formatDeltaNumber(delta: number, unit: SpecUnit): string {
  const clean = cleanFloat(delta)
  const sign = clean > 0 ? '+' : ''
  return `${sign}${formatPreciseNumber(clean)}${unitGlyph(unit) ? ' ' + unitGlyph(unit) : ''}`
}

export function formatPercentDelta(baseline: number, compare: number): { percent?: number; display: string } {
  if (Math.abs(baseline) < 1e-12) {
    return { percent: undefined, display: '— (零基準)' }
  }
  const pct = cleanFloat(((compare - baseline) / baseline) * 100)
  const sign = pct > 0 ? '+' : ''
  return { percent: pct, display: `${sign}${pct.toFixed(2)}%` }
}

/** Normalize baseline engineering value into the compare unit before any subtraction or percentage. */
export function normalizeEngineeringPair(
  base?: { value?: number; unit?: SpecUnit },
  cmp?: { value?: number; unit?: SpecUnit },
): { baseValue: number; compareValue: number; delta: number; unit: SpecUnit } | null {
  const bVal = base?.value
  const cVal = cmp?.value
  if (bVal === undefined || cVal === undefined || !Number.isFinite(bVal) || !Number.isFinite(cVal)) return null
  const bUnit: SpecUnit = base?.unit ?? 'nm'
  const cUnit: SpecUnit = cmp?.unit ?? bUnit
  if (!areUnitsCompatible(bUnit, cUnit)) return null
  const baseValue = bUnit === cUnit ? cleanFloat(bVal) : cleanFloat(convertUnitValue(bVal, bUnit, cUnit))
  const compareValue = cleanFloat(cVal)
  return { baseValue, compareValue, delta: cleanFloat(compareValue - baseValue), unit: cUnit }
}

function approxEqValue(a?: number, b?: number, unitA: SpecUnit = 'nm', unitB: SpecUnit = 'nm'): boolean {
  if (a === undefined && b === undefined) return true
  if (a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) return false
  if (!areUnitsCompatible(unitA, unitB)) return false
  const bInA = unitA === unitB ? b : cleanFloat(convertUnitValue(b, unitB, unitA))
  return Math.abs(a - bInA) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(bInA))
}

/** Compare spec limits after unit normalization; 160 nm and 0.16 um are equivalent limits. */
export function normalizedLimitsEquivalent(
  a?: { min?: number; max?: number; nominal?: number; unit?: SpecUnit },
  b?: { min?: number; max?: number; nominal?: number; unit?: SpecUnit },
): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  const unitA = a.unit ?? 'nm'
  const unitB = b.unit ?? unitA
  if (!areUnitsCompatible(unitA, unitB)) return false
  return (
    approxEqValue(a.min, b.min, unitA, unitB) &&
    approxEqValue(a.max, b.max, unitA, unitB) &&
    approxEqValue(a.nominal, b.nominal, unitA, unitB)
  )
}

export function classifySpecChange(opts: {
  valueChanged?: boolean
  limitsEquivalent: boolean
  versionOrSourceChanged: boolean
  unitExpressionChanged: boolean
}): SpecChangeKind {
  if (opts.valueChanged) return 'engineering_value'
  if (!opts.limitsEquivalent) return 'spec_limits'
  if (opts.versionOrSourceChanged) return 'version_only'
  if (opts.unitExpressionChanged) return 'unit_expression_only'
  return 'none'
}

function approxEq(a?: number, b?: number): boolean {
  if (a === undefined && b === undefined) return true
  if (a === undefined || b === undefined) return false
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
}

function getNodeMaterialSummary(n: ProfileNode): string {
  if (n.type === 'layer' || n.type === 'path' || n.type === 'implant') return n.mat
  if (n.type === 'trench' || n.type === 'branch') return `${n.fillMat}/${n.oxideMat}`
  return ''
}

function compareNodeDetails(a: ProfileNode, b: ProfileNode): {
  status: NodeDiffStatus
  geometryChanges: string[]
  materialChange?: { from: string; to: string }
  engineeringChanges: string[]
  styleOnlyChanges: string[]
} {
  const geometryChanges: string[] = []
  const engineeringChanges: string[] = []
  const styleOnlyChanges: string[] = []
  let materialChange: { from: string; to: string } | undefined

  if (a.type !== b.type) {
    geometryChanges.push(`類型變更 ${a.type} → ${b.type}`)
  } else {
    const matA = getNodeMaterialSummary(a)
    const matB = getNodeMaterialSummary(b)
    if (matA !== matB) {
      materialChange = { from: matA, to: matB }
    }

    if (a.type === 'layer' && b.type === 'layer') {
      if (!approxEq(a.x, b.x) || !approxEq(a.y, b.y)) geometryChanges.push(`位置 (${a.x},${a.y}) → (${b.x},${b.y})`)
      if (!approxEq(a.w, b.w)) geometryChanges.push(`寬度 ${a.w} → ${b.w} px`)
      if (!approxEq(a.h, b.h)) geometryChanges.push(`高度 ${a.h} → ${b.h} px`)
    } else if (a.type === 'trench' && b.type === 'trench') {
      if (!approxEq(a.x, b.x) || !approxEq(a.y, b.y)) geometryChanges.push(`位置 (${a.x},${a.y}) → (${b.x},${b.y})`)
      if (!approxEq(a.w, b.w)) geometryChanges.push(`槽寬 ${a.w} → ${b.w} px`)
      if (!approxEq(a.h, b.h)) geometryChanges.push(`槽深 ${a.h} → ${b.h} px`)
      if (!approxEq(a.taper, b.taper)) geometryChanges.push(`斜壁 ${a.taper} → ${b.taper} px`)
      if (!approxEq(a.radius, b.radius)) geometryChanges.push(`圓角 ${a.radius} → ${b.radius} px`)
      if (!approxEq(a.oxideThick, b.oxideThick)) geometryChanges.push(`氧化膜厚 ${a.oxideThick} → ${b.oxideThick} px`)
    } else if (a.type === 'branch' && b.type === 'branch') {
      if (!approxEq(a.angleDeg, b.angleDeg)) geometryChanges.push(`角度 ${a.angleDeg}° → ${b.angleDeg}°`)
      if (!approxEq(a.length, b.length)) geometryChanges.push(`長度 ${a.length} → ${b.length} px`)
      if (!approxEq(a.entryW, b.entryW) || !approxEq(a.tipW, b.tipW)) geometryChanges.push(`寬度 ${a.entryW}/${a.tipW} → ${b.entryW}/${b.tipW} px`)
      if (!approxEq(a.oxideThick, b.oxideThick)) geometryChanges.push(`氧化膜厚 ${a.oxideThick} → ${b.oxideThick} px`)
    } else if (a.type === 'implant' && b.type === 'implant') {
      if (!approxEq(a.x, b.x) || !approxEq(a.y, b.y) || !approxEq(a.w, b.w) || !approxEq(a.h, b.h)) {
        geometryChanges.push(`摻雜區 (${a.w}×${a.h}) → (${b.w}×${b.h}) px`)
      }
    } else if (a.type === 'path' && b.type === 'path') {
      if (JSON.stringify(a.anchors) !== JSON.stringify(b.anchors)) geometryChanges.push('自由路徑節點幾何變更')
    } else if (a.type === 'dimension' && b.type === 'dimension') {
      if (!approxEq(a.x1, b.x1) || !approxEq(a.y1, b.y1) || !approxEq(a.x2, b.x2) || !approxEq(a.y2, b.y2)) {
        geometryChanges.push('標註端點變更')
      }
      if (!approxEq(a.labelX, b.labelX) || !approxEq(a.labelY, b.labelY)) {
        styleOnlyChanges.push('標註文字位置調整')
      }
      if (a.label !== b.label && geometryChanges.length === 0) {
        styleOnlyChanges.push(`標註文字「${a.label}」→「${b.label}」`)
      }
    }

    // Compare engineering specs on node
    const specKeys = new Set([...Object.keys(a.specs ?? {}), ...Object.keys(b.specs ?? {})])
    for (const key of specKeys) {
      const sa = a.specs?.[key]
      const sb = b.specs?.[key]
      if (!sa && sb) {
        engineeringChanges.push(`新增規格 ${key}`)
      } else if (sa && !sb) {
        engineeringChanges.push(`移除規格 ${key}`)
      } else if (sa && sb) {
        const valChanged = !approxEq(sa.designValue, sb.designValue) || sa.unit !== sb.unit
        const limChanged = !approxEq(sa.min, sb.min) || !approxEq(sa.max, sb.max) || !approxEq(sa.nominal, sb.nominal)
        if (valChanged) {
          engineeringChanges.push(`${key} 設計值 ${sa.designValue ?? '—'} ${sa.unit} → ${sb.designValue ?? '—'} ${sb.unit}`)
        }
        if (limChanged) {
          engineeringChanges.push(`${key} 規格界限變更`)
        }
      }
    }

    // Style-only metadata (label, roleTag, visible, thin)
    if ('label' in a && 'label' in b && a.type !== 'dimension' && a.label !== b.label) {
      styleOnlyChanges.push(`顯示圖說「${a.label}」→「${b.label}」`)
    }
    if (a.name !== b.name && geometryChanges.length === 0 && !materialChange && engineeringChanges.length === 0) {
      styleOnlyChanges.push(`名稱「${a.name}」→「${b.name}」`)
    }
    if (a.visible !== b.visible) {
      styleOnlyChanges.push(b.visible ? '顯示切換：隱藏 → 顯示' : '顯示切換：顯示 → 隱藏')
    }
  }

  let status: NodeDiffStatus = 'unchanged'
  if (geometryChanges.length > 0) status = 'geometry_changed'
  else if (materialChange) status = 'material_changed'
  else if (engineeringChanges.length > 0) status = 'engineering_changed'
  else if (styleOnlyChanges.length > 0) status = 'style_only'

  return { status, geometryChanges, materialChange, engineeringChanges, styleOnlyChanges }
}

export function diffSnapshots(
  baselineSnap: StepCheckpointSnapshot,
  compareSnap: StepCheckpointSnapshot,
): NodeDiffEntry[] {
  const entries: NodeDiffEntry[] = []
  const seen = new Set<string>()
  const allIds = [...new Set([...baselineSnap.nodeIds, ...compareSnap.nodeIds])]

  for (const id of allIds) {
    if (seen.has(id)) continue
    seen.add(id)
    const a = baselineSnap.nodes[id]
    const b = compareSnap.nodes[id]
    if (!a && !b) continue
    if (!a && b) {
      entries.push({
        nodeId: id,
        nodeName: b.name,
        nodeType: b.type,
        status: 'added',
        isStructuralChange: b.type !== 'dimension' && b.type !== 'callout',
        compareNode: b,
        geometryChanges: ['新增結構'],
        engineeringChanges: [],
        styleOnlyChanges: [],
        bounds: getNodeBounds(b) ?? undefined,
      })
      continue
    }
    if (a && !b) {
      entries.push({
        nodeId: id,
        nodeName: a.name,
        nodeType: a.type,
        status: 'removed',
        isStructuralChange: a.type !== 'dimension' && a.type !== 'callout',
        baselineNode: a,
        geometryChanges: ['移除結構'],
        engineeringChanges: [],
        styleOnlyChanges: [],
        bounds: getNodeBounds(a) ?? undefined,
      })
      continue
    }
    const cmp = compareNodeDetails(a!, b!)
    entries.push({
      nodeId: id,
      nodeName: b!.name || a!.name,
      nodeType: b!.type,
      status: cmp.status,
      isStructuralChange: cmp.status === 'geometry_changed' || cmp.status === 'material_changed' || cmp.status === 'engineering_changed',
      baselineNode: a,
      compareNode: b,
      geometryChanges: cmp.geometryChanges,
      materialChange: cmp.materialChange,
      engineeringChanges: cmp.engineeringChanges,
      styleOnlyChanges: cmp.styleOnlyChanges,
      bounds: getNodeBounds(b!) ?? getNodeBounds(a!) ?? undefined,
    })
  }
  return entries
}

const PARAM_LABELS: Record<string, string> = {
  thickness: '厚度',
  depth: '深度',
  width: '寬度',
  spacing: '間距',
  pitch: '節距',
  angle: '角度',
  fillet: '圓角',
  filmThickness: '氧化膜厚',
}

export function computeEngineeringDiffsFromSnapshots(
  baselineSnap: StepCheckpointSnapshot,
  compareSnap: StepCheckpointSnapshot,
  opts: {
    stepId?: string
    stepCode?: string
    sectionId?: string
    sectionMatched: boolean
    baselineAb?: Artboard
    compareAb?: Artboard
  },
): EngineeringDiffItem[] {
  const items: EngineeringDiffItem[] = []
  const allIds = [...new Set([...baselineSnap.nodeIds, ...compareSnap.nodeIds])]
  const isAnisotropic = Boolean(
    opts.baselineAb?.styleOverrides?.nonUniformHint || opts.compareAb?.styleOverrides?.nonUniformHint,
  )
  const isUncalibrated = Boolean(
    opts.baselineAb?.scaleMode === 'schematic' && opts.compareAb?.scaleMode === 'schematic',
  )

  for (const nodeId of allIds) {
    const a = baselineSnap.nodes[nodeId]
    const b = compareSnap.nodes[nodeId]
    const nodeName = b?.name ?? a?.name ?? nodeId
    const specKeys = new Set([...Object.keys(a?.specs ?? {}), ...Object.keys(b?.specs ?? {})])

    for (const paramKey of specKeys) {
      const sa = a?.specs?.[paramKey]
      const sb = b?.specs?.[paramKey]
      const unit: SpecUnit = sb?.unit ?? sa?.unit ?? 'nm'
      const featureLabel = `${nodeName} · ${PARAM_LABELS[paramKey] ?? paramKey}`
      const id = `${opts.stepId ?? 'final'}:${nodeId}:${paramKey}`

      const baseMeas = sa?.measurements?.[sa.measurements.length - 1] ?? sa?.measurement
      const cmpMeas = sb?.measurements?.[sb.measurements.length - 1] ?? sb?.measurement

      const baselineRange = sa
        ? { min: sa.min, nominal: sa.nominal, max: sa.max, specVersion: sa.version ?? sa.sourceRef }
        : undefined
      const compareRange = sb
        ? { min: sb.min, nominal: sb.nominal, max: sb.max, specVersion: sb.version ?? sb.sourceRef }
        : undefined

      const limitsEquivalent = normalizedLimitsEquivalent(
        sa ? { min: sa.min, nominal: sa.nominal, max: sa.max, unit: sa.unit } : undefined,
        sb ? { min: sb.min, nominal: sb.nominal, max: sb.max, unit: sb.unit } : undefined,
      )
      const versionOrSourceChanged = Boolean(
        sa && sb && (sa.version ?? sa.sourceRef ?? '') !== (sb.version ?? sb.sourceRef ?? ''),
      )
      const unitExpressionChanged = Boolean(sa && sb && sa.unit !== sb.unit)
      const specVersionChanged = Boolean(sa && sb && (!limitsEquivalent || versionOrSourceChanged))

      if (!opts.sectionMatched) {
        items.push({
          id, stepId: opts.stepId, stepCode: opts.stepCode, sectionId: opts.sectionId,
          nodeId, nodeName, paramKey, featureLabel, sourceKind: 'design_spec', unit,
          baselineDisplay: sa?.designValue !== undefined ? `${formatPreciseNumber(sa.designValue)} ${unitGlyph(sa.unit)}` : '—',
          compareDisplay: sb?.designValue !== undefined ? `${formatPreciseNumber(sb.designValue)} ${unitGlyph(sb.unit)}` : '—',
          deltaDisplay: '無法定量比較（切面不對應）',
          baselineRange, compareRange, specVersionChanged,
          specChangeKind: classifySpecChange({ limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }),
          reliability: 'unmatched_section',
          reliabilityNote: '兩側切面無法對應，不可推算定量差額',
          changed: true,
        })
        continue
      }

      if (sa?.location && sb?.location && sa.location !== sb.location) {
        items.push({
          id, stepId: opts.stepId, stepCode: opts.stepCode, sectionId: opts.sectionId,
          nodeId, nodeName, paramKey, featureLabel, sourceKind: 'design_spec', unit,
          baselineDisplay: sa.designValue !== undefined ? `${formatPreciseNumber(sa.designValue)} ${unitGlyph(sa.unit)} (${sa.location})` : '—',
          compareDisplay: sb.designValue !== undefined ? `${formatPreciseNumber(sb.designValue)} ${unitGlyph(sb.unit)} (${sb.location})` : '—',
          deltaDisplay: '無法定量比較（工程位置不同）',
          baselineRange, compareRange, specVersionChanged,
          specChangeKind: classifySpecChange({ limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }),
          reliability: 'different_location',
          reliabilityNote: `工程位置不符（${sa.location} vs ${sb.location}），不可直接相減`,
          changed: true,
        })
        continue
      }

      if (sa && sb && !areUnitsCompatible(sa.unit, sb.unit)) {
        items.push({
          id, stepId: opts.stepId, stepCode: opts.stepCode, sectionId: opts.sectionId,
          nodeId, nodeName, paramKey, featureLabel, sourceKind: 'design_spec', unit,
          baselineDisplay: sa.designValue !== undefined ? `${formatPreciseNumber(sa.designValue)} ${unitGlyph(sa.unit)}` : '—',
          compareDisplay: sb.designValue !== undefined ? `${formatPreciseNumber(sb.designValue)} ${unitGlyph(sb.unit)}` : '—',
          deltaDisplay: '單位量綱不符',
          baselineRange, compareRange, specVersionChanged,
          specChangeKind: classifySpecChange({ limitsEquivalent, versionOrSourceChanged, unitExpressionChanged }),
          reliability: 'unit_mismatch',
          reliabilityNote: `單位 ${sa.unit} 與 ${sb.unit} 量綱不相容`,
          changed: true,
        })
        continue
      }

      const pair = normalizeEngineeringPair(
        sa ? { value: sa.designValue, unit: sa.unit } : undefined,
        sb ? { value: sb.designValue, unit: sb.unit } : undefined,
      )
      if (!pair) {
        // Explicit design values missing or incomparable — NEVER fabricate quantitative delta from schematic pixels!
        const reliability = isAnisotropic ? 'anisotropic' : isUncalibrated ? 'uncalibrated' : 'insufficient_data'
        const rawBase = sa?.designValue
        const rawCmp = sb?.designValue
        items.push({
          id, stepId: opts.stepId, stepCode: opts.stepCode, sectionId: opts.sectionId,
          nodeId, nodeName, paramKey, featureLabel, sourceKind: 'design_spec', unit,
          baselineValue: rawBase, compareValue: rawCmp,
          baselineDisplay: rawBase !== undefined ? `${formatPreciseNumber(rawBase)} ${unitGlyph(sa!.unit)}` : '未填設計值',
          compareDisplay: rawCmp !== undefined ? `${formatPreciseNumber(rawCmp)} ${unitGlyph(sb!.unit)}` : '未填設計值',
          deltaDisplay: '資料不足（無完整設計值）',
          baselineRange, compareRange, specVersionChanged,
          specChangeKind: classifySpecChange({
            limitsEquivalent, versionOrSourceChanged, unitExpressionChanged,
          }),
          measurementBaseline: baseMeas ? { value: baseMeas.value, unit: baseMeas.unit, source: baseMeas.source } : undefined,
          measurementCompare: cmpMeas ? { value: cmpMeas.value, unit: cmpMeas.unit, source: cmpMeas.source } : undefined,
          reliability,
          reliabilityNote: isAnisotropic
            ? '非等比例圖面且缺少明確工程設計值，不推算定量差額'
            : isUncalibrated
              ? '未校正示意圖且缺少明確工程設計值，不推算定量差額'
              : '至少一側缺少明確設計值',
          changed: rawBase !== rawCmp || specVersionChanged,
        })
        continue
      }

      // Delta = compare - baseline after normalizing both sides into compare's display unit.
      const { baseValue: baseInCmpUnit, compareValue: rawCmp, delta } = pair
      const pct = formatPercentDelta(baseInCmpUnit, rawCmp)
      const valueChanged = Math.abs(delta) > 1e-9 * Math.max(1, Math.abs(baseInCmpUnit), Math.abs(rawCmp))
      const changed = valueChanged || specVersionChanged
      const specChangeKind = classifySpecChange({
        valueChanged, limitsEquivalent, versionOrSourceChanged, unitExpressionChanged,
      })

      items.push({
        id, stepId: opts.stepId, stepCode: opts.stepCode, sectionId: opts.sectionId,
        nodeId, nodeName, paramKey, featureLabel, sourceKind: 'design_spec', unit: sb!.unit,
        baselineValue: baseInCmpUnit,
        compareValue: rawCmp,
        baselineDisplay: `${formatPreciseNumber(pair.baseValue)} ${unitGlyph(sa!.unit)}`.trim(),
        compareDisplay: `${formatPreciseNumber(rawCmp)} ${unitGlyph(sb!.unit)}`.trim(),
        delta,
        deltaDisplay: formatDeltaNumber(delta, sb!.unit),
        percentDelta: pct.percent,
        percentDisplay: pct.display,
        baselineRange, compareRange, specVersionChanged, specChangeKind,
        measurementBaseline: baseMeas ? { value: baseMeas.value, unit: baseMeas.unit, source: baseMeas.source } : undefined,
        measurementCompare: cmpMeas ? { value: cmpMeas.value, unit: cmpMeas.unit, source: cmpMeas.source } : undefined,
        reliability: 'quantitative',
        changed,
      })
    }
  }
  return items
}
