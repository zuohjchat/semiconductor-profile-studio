import type { Artboard, ProfileNode, SpecUnit } from '../document/types'
import { formatPreciseNumber } from '../document/sem'
import { areUnitsCompatible, convertUnitValue } from '../commands/wave2Handlers'
import { getNodeBounds } from '../commands/operations'
import type { DesignCheckSourceRef, DesignSpecRule } from './types'

const VALID_SPEC_UNITS = new Set<string>(['nm', 'um', 'A', 'deg', 'ratio'])

function cleanFloat(n: number): number {
  if (Math.abs(n) < 1e-12) return 0
  return Number(n.toPrecision(12))
}

function unitGlyph(u: SpecUnit): string {
  return u === 'um' ? 'μm' : u === 'A' ? 'Å' : u === 'deg' ? '°' : u === 'ratio' ? '' : u
}

export function validateDesignSpecRule(rule: DesignSpecRule): string | null {
  if (!rule || typeof rule !== 'object') return '規格規則格式無效'
  if (!rule.name || !rule.name.trim()) return '規格檢查名稱不可為空白'
  if (!VALID_SPEC_UNITS.has(rule.unit)) return `不支援的規格單位：${String(rule.unit)}`
  if (rule.min !== undefined && !Number.isFinite(rule.min)) return '規格下限 (Min) 必須為有限數值'
  if (rule.max !== undefined && !Number.isFinite(rule.max)) return '規格上限 (Max) 必須為有限數值'
  if (rule.nominal !== undefined && !Number.isFinite(rule.nominal)) return '規格標稱值 (Nominal) 必須為有限數值'
  if (rule.min !== undefined && rule.max !== undefined && rule.min > rule.max) {
    return `下限 (${rule.min}) 不可大於上限 (${rule.max})`
  }
  if ((rule.scope === 'step_before' || rule.scope === 'step_after') && !rule.stepId?.trim()) {
    return '指定站點規格必須選擇目標站點 (stepId)'
  }
  const terms = Array.isArray(rule.terms) ? rule.terms : []
  if (rule.exprKind === 'single_value') {
    if (terms.length !== 1) return `單一特徵規格需剛好指定 1 個運算項（目前 ${terms.length} 項）`
  } else if (rule.exprKind === 'sum') {
    if (terms.length < 2) return `跨層加總規格至少需 2 個運算項（目前 ${terms.length} 項）`
  } else if (rule.exprKind === 'difference') {
    if (terms.length < 2) return `差值／剩餘厚度規格至少需 2 個運算項（目前 ${terms.length} 項）`
    const hasPos = terms.some((t) => t.sign === 1)
    const hasNeg = terms.some((t) => t.sign === -1)
    if (!hasPos || !hasNeg) return '差值／剩餘厚度規格必須同時包含正項 (+) 與扣減項 (−)'
  } else if (rule.exprKind === 'distance') {
    if (terms.length !== 2) return `間距規格需明確指定 2 個物件特徵（目前 ${terms.length} 項）`
    if (!terms[0]?.ref?.nodeId || !terms[1]?.ref?.nodeId) {
      return '間距規格的兩項皆必須指定實際結構物件（不可為常數）'
    }
    if (terms[0].ref.nodeId === terms[1].ref.nodeId) {
      return '間距規格不可指定同一物件與自身計算間距'
    }
  } else {
    return `不支援的運算模式：${String(rule.exprKind)}`
  }

  for (let i = 0; i < terms.length; i++) {
    const t = terms[i]
    if (!t || !t.ref || (t.sign !== 1 && t.sign !== -1)) {
      return `第 ${i + 1} 個運算項缺少有效正負號或參考定義`
    }
    if (t.ref.constantOffset) {
      if (!Number.isFinite(t.ref.constantOffset.value)) {
        return `第 ${i + 1} 個運算項的常數值無效（非有限數值）`
      }
      if (!VALID_SPEC_UNITS.has(t.ref.constantOffset.unit)) {
        return `第 ${i + 1} 個運算項的常數單位無效`
      }
      if (!areUnitsCompatible(t.ref.constantOffset.unit, rule.unit)) {
        return `第 ${i + 1} 個運算項常數單位 ${t.ref.constantOffset.unit} 與規格單位 ${rule.unit} 量綱不符`
      }
    } else if (!t.ref.nodeId?.trim()) {
      return `第 ${i + 1} 個運算項缺少目標物件或常數設定`
    }
  }
  return null
}

export function validateCrossLayerConsistency(rule: DesignSpecRule): string | null {
  if (rule.terms.length <= 1) return null
  const seenKeys = new Set<string>()
  const sections = new Set<string>()
  const locations = new Set<string>()
  const directions = new Set<string>()
  const datums = new Set<string>()

  for (const t of rule.terms) {
    if (t.ref.constantOffset) continue
    const termPhase = t.ref.phase ?? (rule.scope === 'step_before' && (!t.ref.stepId || t.ref.stepId === rule.stepId) ? 'before' : 'after')
    const dedupeKey = `${t.ref.stepId ?? rule.stepId ?? 'cur'}::${termPhase}::${t.ref.sectionId ?? rule.sectionId ?? ''}::${t.ref.nodeId ?? ''}::${t.ref.paramKey ?? ''}`
    if (seenKeys.has(dedupeKey)) {
      return '偵測到重複引用同一特徵，禁止重複加總'
    }
    seenKeys.add(dedupeKey)
    if (t.ref.sectionId) sections.add(t.ref.sectionId)
    if (t.ref.location) locations.add(t.ref.location)
    if (t.ref.direction) directions.add(t.ref.direction)
    if (t.ref.datum) datums.add(t.ref.datum)
  }

  if (sections.size > 1) return '跨不同剖面切面，不可直接進行跨層運算'
  if (locations.size > 1) return '引用特徵位於不同位置，無法直接加減'
  if (directions.size > 1) return '引用特徵量測方向不一致，無法直接加減'
  if (datums.size > 1) return '引用特徵基準面不一致，無法直接加減'
  return null
}

export function evaluateDistanceOnSnapshot(
  ctx: { nodes: Record<string, ProfileNode>; trusted: boolean; untrustedReason?: string; stepCode?: string; artboard?: Artboard },
  rule: DesignSpecRule,
): { ok: true; value: number; expr: string; sources: DesignCheckSourceRef[] } | { ok: false; status: 'insufficient_data' | 'needs_review'; reason: string } {
  if (rule.terms.length !== 2) {
    return { ok: false, status: 'needs_review', reason: '間距檢查需明確指定兩個特徵' }
  }
  if (!ctx.trusted) return { ok: false, status: 'needs_review', reason: ctx.untrustedReason || '來源站點尚未確認' }
  const ab = ctx.artboard
  if (!ab || ab.scaleMode !== 'calibrated' || !ab.calibration || !(ab.calibration.pxPerUm > 0) || ab.styleOverrides?.nonUniformHint) {
    return { ok: false, status: 'insufficient_data', reason: '畫板未完成等比例校正，無法計算物理間距' }
  }
  if (!areUnitsCompatible('um', rule.unit)) {
    return { ok: false, status: 'needs_review', reason: `間距檢查僅支援長度單位（目前為 ${rule.unit}）` }
  }
  const a = rule.terms[0].ref.nodeId ? ctx.nodes[rule.terms[0].ref.nodeId] : undefined
  const b = rule.terms[1].ref.nodeId ? ctx.nodes[rule.terms[1].ref.nodeId] : undefined
  if (!a || !b) return { ok: false, status: 'insufficient_data', reason: '找不到間距檢查所需的兩個目標物件' }

  const unsupportedNode = (n: ProfileNode): string | null => {
    if (n.type === 'group') return `群組「${n.name}」無法直接以外接矩形計算精確工程間距`
    if (n.type === 'branch') return `斜向分支「${n.name}」非軸對齊矩形，無法以外接矩形推算精確工程間距`
    if (n.type === 'path') return `自由路徑「${n.name}」可能為非矩形或斜邊，無法以外接矩形推算精確工程間距`
    if (n.type === 'trench' && n.taper > 0) {
      return `斜壁溝槽「${n.name}」(taper=${n.taper}) 側壁傾斜，無法直接以外接矩形距離當成精確工程間距`
    }
    return null
  }
  const errA = unsupportedNode(a)
  if (errA) return { ok: false, status: 'needs_review', reason: errA }
  const errB = unsupportedNode(b)
  if (errB) return { ok: false, status: 'needs_review', reason: errB }

  const ba = getNodeBounds(a)
  const bb = getNodeBounds(b)
  const dir = rule.terms[0].ref.direction ?? 'horizontal'
  let gapPx = 0
  if (dir === 'vertical') {
    const horizOverlap = Math.min(ba.x + ba.w, bb.x + bb.w) - Math.max(ba.x, bb.x)
    if (horizOverlap <= 0) {
      return { ok: false, status: 'needs_review', reason: `「${a.name}」與「${b.name}」在水平投影上無重疊，無法定義垂直間距` }
    }
    const [top, bot] = ba.y <= bb.y ? [ba, bb] : [bb, ba]
    gapPx = bot.y - (top.y + top.h)
  } else {
    const vertOverlap = Math.min(ba.y + ba.h, bb.y + bb.h) - Math.max(ba.y, bb.y)
    if (vertOverlap <= 0) {
      return { ok: false, status: 'needs_review', reason: `「${a.name}」與「${b.name}」在垂直投影上無重疊，無法定義水平間距` }
    }
    const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba]
    gapPx = right.x - (left.x + left.w)
  }
  if (!Number.isFinite(gapPx)) return { ok: false, status: 'insufficient_data', reason: '無法計算幾何間距' }
  if (gapPx < 0) {
    return { ok: false, status: 'needs_review', reason: `「${a.name}」與「${b.name}」幾何重疊，無法以正間距判定` }
  }
  const um = gapPx / ab.calibration.pxPerUm
  const val = cleanFloat(convertUnitValue(um, 'um', rule.unit))
  return {
    ok: true,
    value: val,
    expr: `間距(${a.name}, ${b.name}) = ${formatPreciseNumber(val)} ${unitGlyph(rule.unit)}`,
    sources: [
      { stepId: rule.stepId, stepCode: ctx.stepCode, nodeId: a.id, label: a.name },
      { stepId: rule.stepId, stepCode: ctx.stepCode, nodeId: b.id, label: b.name },
    ],
  }
}
