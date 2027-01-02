import type { Artboard, ProfileDocument, ProfileNode, SpecUnit } from '../document/types'
import { formatPreciseNumber } from '../document/sem'
import { areUnitsCompatible, convertUnitValue } from '../commands/wave2Handlers'
import { getNodeBounds } from '../commands/operations'
import type { ResolvedTimeline } from './engine'
import type {
  DesignCheckChangeDelta,
  DesignCheckResult,
  DesignCheckSourceRef,
  DesignCheckStatus,
  DesignCheckSummary,
  DesignFeatureRef,
  DesignSpecRule,
} from './types'

function cleanFloat(n: number): number {
  if (Math.abs(n) < 1e-12) return 0
  return Number(n.toPrecision(12))
}

function unitGlyph(u: SpecUnit): string {
  return u === 'um' ? 'μm' : u === 'A' ? 'Å' : u === 'deg' ? '°' : u === 'ratio' ? '' : u
}

interface ResolvedTermValue {
  ok: true
  valueInTargetUnit: number
  sourceRef: DesignCheckSourceRef
  exprPiece: string
}

interface ResolvedTermError {
  ok: false
  status: 'needs_review' | 'insufficient_data'
  reason: string
  sourceRef?: DesignCheckSourceRef
}

function resolveSnapshotForRule(
  doc: ProfileDocument,
  timeline: ResolvedTimeline | null,
  scope: DesignSpecRule['scope'],
  stepId?: string,
): { nodes: Record<string, ProfileNode>; trusted: boolean; untrustedReason?: string; stepCode?: string; stepName?: string; artboard?: Artboard } {
  if (scope === 'single_doc' || !timeline) {
    const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0]
    return { nodes: doc.nodes, trusted: true, artboard: ab }
  }
  const secDef = doc.processFlow?.sections.find((s) => s.id === timeline.sectionId)
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0]
  if (scope === 'final') {
    const fv = timeline.finalView
    return {
      nodes: fv.snapshot.nodes,
      trusted: fv.isComplete || (fv.lastValidStepId !== null && fv.errorCount === 0 && fv.needsReviewCount === 0),
      untrustedReason: fv.gapSummary,
      stepCode: 'Final',
      stepName: 'Final Profile',
      artboard: ab,
    }
  }
  if (!stepId) {
    return { nodes: {}, trusted: false, untrustedReason: '規則未指定目標站點', artboard: ab }
  }
  const st = timeline.byStepId[stepId]
  if (!st) {
    return { nodes: {}, trusted: false, untrustedReason: `找不到指定站點 ${stepId}`, artboard: ab }
  }
  const snap = scope === 'step_before' ? st.before : st.after
  const trusted = scope === 'step_before' ? !st.commandError : st.trusted && !st.isPending && !st.commandError
  return {
    nodes: snap.nodes,
    trusted,
    untrustedReason: st.commandError ?? st.syncReason,
    stepCode: st.stepCode,
    stepName: st.stepName,
    artboard: ab,
  }
}

function resolveSingleTerm(
  doc: ProfileDocument,
  timeline: ResolvedTimeline | null,
  rule: DesignSpecRule,
  ref: DesignFeatureRef,
): ResolvedTermValue | ResolvedTermError {
  if (ref.constantOffset) {
    const c = ref.constantOffset
    if (!Number.isFinite(c.value)) {
      return { ok: false, status: 'insufficient_data', reason: '常數輸入值無效' }
    }
    if (!areUnitsCompatible(c.unit, rule.unit)) {
      return { ok: false, status: 'needs_review', reason: `常數單位 ${c.unit} 與規格單位 ${rule.unit} 量綱不符` }
    }
    const val = cleanFloat(convertUnitValue(c.value, c.unit, rule.unit))
    const label = c.label || c.source || '製程變更量'
    return {
      ok: true,
      valueInTargetUnit: val,
      sourceRef: {
        stepId: ref.stepId,
        label,
        valueText: `${formatPreciseNumber(c.value)} ${unitGlyph(c.unit)}`.trim(),
      },
      exprPiece: `${label} (${formatPreciseNumber(c.value)} ${unitGlyph(c.unit)})`,
    }
  }

  // Determine which snapshot to read this term from
  const termStepId = ref.stepId ?? rule.stepId
  const termScope = ref.stepId ? 'step_after' : rule.scope
  const ctx = resolveSnapshotForRule(doc, timeline, termScope, termStepId)
  const stepResolved = termStepId ? timeline?.byStepId[termStepId] : undefined
  const nodeCreatedAtThisStep = Boolean(ref.nodeId && stepResolved && !stepResolved.commandError && !stepResolved.isPending && stepResolved.delta.addedIds.includes(ref.nodeId))
  if (!ctx.trusted && !nodeCreatedAtThisStep) {
    return {
      ok: false,
      status: 'needs_review',
      reason: ctx.untrustedReason || '來源站點尚未確認或存在異常，不可宣稱合格',
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: ref.nodeId, paramKey: ref.paramKey, label: ref.label || ref.nodeId || '未知來源' },
    }
  }

  const node = ref.nodeId ? ctx.nodes[ref.nodeId] : undefined
  if (!node) {
    return {
      ok: false,
      status: 'insufficient_data',
      reason: `找不到目標物件「${ref.label || ref.nodeId || '未指定'}」`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: ref.nodeId, paramKey: ref.paramKey, label: ref.label || ref.nodeId || '缺漏物件' },
    }
  }
  const paramKey = ref.paramKey || 'thickness'
  const spec = node.specs?.[paramKey]
  if (!spec) {
    return {
      ok: false,
      status: 'insufficient_data',
      reason: `物件「${node.name}」缺少 ${paramKey} 工程資料`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: node.id, paramKey, label: ref.label || `${node.name}.${paramKey}` },
    }
  }
  // Never self-certify using requirement nominal alone when no independent designValue exists!
  if (spec.designValue === undefined || !Number.isFinite(spec.designValue)) {
    return {
      ok: false,
      status: 'insufficient_data',
      reason: `物件「${node.name}」僅有規格標稱或未填實際設計值（不可拿規格標稱自證合格）`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: node.id, paramKey, label: ref.label || `${node.name}.${paramKey}` },
    }
  }
  if (!areUnitsCompatible(spec.unit, rule.unit)) {
    return {
      ok: false,
      status: 'needs_review',
      reason: `物件「${node.name}」單位 ${spec.unit} 與規格單位 ${rule.unit} 量綱不符`,
      sourceRef: { stepId: termStepId, stepCode: ctx.stepCode, nodeId: node.id, paramKey, label: ref.label || `${node.name}.${paramKey}` },
    }
  }

  const converted = cleanFloat(convertUnitValue(spec.designValue, spec.unit, rule.unit))
  const label = ref.label || `${ctx.stepCode ? `${ctx.stepCode} ` : ''}${node.name}`
  return {
    ok: true,
    valueInTargetUnit: converted,
    sourceRef: {
      stepId: termStepId,
      stepCode: ctx.stepCode,
      nodeId: node.id,
      paramKey,
      label,
      valueText: `${formatPreciseNumber(spec.designValue)} ${unitGlyph(spec.unit)}`.trim(),
    },
    exprPiece: `${label} (${formatPreciseNumber(spec.designValue)} ${unitGlyph(spec.unit)})`,
  }
}

function validateCrossLayerConsistency(rule: DesignSpecRule): string | null {
  if (rule.terms.length <= 1) return null
  const seenKeys = new Set<string>()
  const sections = new Set<string>()
  const locations = new Set<string>()
  const directions = new Set<string>()
  const datums = new Set<string>()

  for (const t of rule.terms) {
    if (t.ref.constantOffset) continue
    const dedupeKey = `${t.ref.stepId ?? rule.stepId ?? 'cur'}::${t.ref.sectionId ?? rule.sectionId ?? ''}::${t.ref.nodeId ?? ''}::${t.ref.paramKey ?? ''}`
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

function evaluateDistanceRule(
  doc: ProfileDocument,
  timeline: ResolvedTimeline | null,
  rule: DesignSpecRule,
): { ok: true; value: number; expr: string; sources: DesignCheckSourceRef[] } | { ok: false; status: 'insufficient_data' | 'needs_review'; reason: string } {
  if (rule.terms.length !== 2) {
    return { ok: false, status: 'needs_review', reason: '間距檢查需明確指定兩個特徵' }
  }
  const ctx = resolveSnapshotForRule(doc, timeline, rule.scope, rule.stepId)
  if (!ctx.trusted) return { ok: false, status: 'needs_review', reason: ctx.untrustedReason || '來源站點尚未確認' }
  const ab = ctx.artboard
  if (!ab || ab.scaleMode !== 'calibrated' || !ab.calibration || !(ab.calibration.pxPerUm > 0) || ab.styleOverrides?.nonUniformHint) {
    return { ok: false, status: 'insufficient_data', reason: '畫板未完成等比例校正，無法計算物理間距' }
  }
  const a = rule.terms[0].ref.nodeId ? ctx.nodes[rule.terms[0].ref.nodeId] : undefined
  const b = rule.terms[1].ref.nodeId ? ctx.nodes[rule.terms[1].ref.nodeId] : undefined
  if (!a || !b) return { ok: false, status: 'insufficient_data', reason: '找不到間距檢查所需的兩個目標物件' }

  const ba = getNodeBounds(a)
  const bb = getNodeBounds(b)
  const dir = rule.terms[0].ref.direction ?? 'horizontal'
  let gapPx = 0
  if (dir === 'vertical') {
    const [top, bot] = ba.y <= bb.y ? [ba, bb] : [bb, ba]
    gapPx = bot.y - (top.y + top.h)
  } else {
    const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba]
    gapPx = right.x - (left.x + left.w)
  }
  if (!Number.isFinite(gapPx)) return { ok: false, status: 'insufficient_data', reason: '無法計算幾何間距' }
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

export function evaluateDesignRule(
  doc: ProfileDocument,
  rule: DesignSpecRule,
  timeline: ResolvedTimeline | null,
): DesignCheckResult {
  const stepMeta = rule.stepId && timeline?.byStepId[rule.stepId]
    ? { stepCode: timeline.byStepId[rule.stepId].stepCode, stepName: timeline.byStepId[rule.stepId].stepName }
    : rule.scope === 'final'
      ? { stepCode: 'Final', stepName: 'Final Profile' }
      : { stepCode: undefined, stepName: undefined }

  if (rule.enabled === false) {
    return {
      ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
      stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
      status: 'not_applicable', unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
      reason: '此規則已停用', expressionText: rule.name, sourceRefs: [],
    }
  }

  // Section mismatch check
  if (rule.sectionId && timeline && rule.sectionId !== timeline.sectionId) {
    return {
      ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
      stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
      status: 'not_applicable', unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
      reason: `規則屬於其他切面 (${rule.sectionId})`, expressionText: rule.name, sourceRefs: [],
    }
  }

  if (timeline?.cycleStepIds && timeline.cycleStepIds.length > 0 && rule.scope !== 'single_doc') {
    return {
      ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
      stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
      status: 'needs_review', unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
      reason: `製程流程存在循環依賴（${timeline.cycleStepIds.join(' → ')}），無法判定合格`,
      expressionText: rule.name, sourceRefs: [],
    }
  }

  const consistencyErr = validateCrossLayerConsistency(rule)
  if (consistencyErr) {
    return {
      ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
      stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
      status: 'needs_review', unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
      reason: consistencyErr, expressionText: rule.name, sourceRefs: [],
    }
  }

  let actualValue: number
  let exprText: string
  let sourceRefs: DesignCheckSourceRef[]

  if (rule.exprKind === 'distance') {
    const dist = evaluateDistanceRule(doc, timeline, rule)
    if (!dist.ok) {
      return {
        ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
        stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
        status: dist.status, unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
        reason: dist.reason, expressionText: rule.name, sourceRefs: [],
      }
    }
    actualValue = dist.value
    exprText = dist.expr
    sourceRefs = dist.sources
  } else {
    if (!rule.terms.length) {
      return {
        ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
        stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
        status: 'insufficient_data', unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
        reason: '未設定檢查目標特徵', expressionText: rule.name, sourceRefs: [],
      }
    }
    let acc = 0
    const pieces: string[] = []
    sourceRefs = []
    for (let i = 0; i < rule.terms.length; i++) {
      const term = rule.terms[i]
      const res = resolveSingleTerm(doc, timeline, rule, term.ref)
      if (!res.ok) {
        if (res.sourceRef) sourceRefs.push(res.sourceRef)
        return {
          ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
          stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
          status: res.status, unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
          reason: res.reason, expressionText: pieces.join(' '), sourceRefs,
        }
      }
      acc = cleanFloat(acc + term.sign * res.valueInTargetUnit)
      sourceRefs.push(res.sourceRef)
      if (i === 0) pieces.push(term.sign < 0 ? `− ${res.exprPiece}` : res.exprPiece)
      else pieces.push(term.sign < 0 ? `− ${res.exprPiece}` : `+ ${res.exprPiece}`)
    }
    actualValue = acc
    exprText = `${pieces.join(' ')} = ${formatPreciseNumber(actualValue)} ${unitGlyph(rule.unit)}`.trim()
  }

  // Evaluate bounds with full precision (no pre-rounding; equality to bound is pass)
  const hasLimits = rule.min !== undefined || rule.max !== undefined
  const scale = Math.max(1, Math.abs(actualValue), Math.abs(rule.min ?? 0), Math.abs(rule.max ?? 0))
  const eps = 1e-12 * scale
  const deltaToNominal = rule.nominal !== undefined ? cleanFloat(actualValue - rule.nominal) : undefined

  let status: DesignCheckStatus
  let violationAmount: number | undefined
  let violationSide: 'above' | 'below' | undefined
  let reason: string

  if (!hasLimits) {
    status = 'reference_only'
    reason = deltaToNominal !== undefined
      ? `僅供對照（無允收上下限，與標稱差 ${deltaToNominal > 0 ? '+' : ''}${formatPreciseNumber(deltaToNominal)} ${unitGlyph(rule.unit)}）`
      : '僅供對照（未設定允收上下限）'
  } else if (rule.max !== undefined && actualValue - rule.max > eps) {
    status = 'ng'
    violationAmount = cleanFloat(actualValue - rule.max)
    violationSide = 'above'
    reason = `超出上限 ${formatPreciseNumber(violationAmount)} ${unitGlyph(rule.unit)}（實際 ${formatPreciseNumber(actualValue)} > 上限 ${formatPreciseNumber(rule.max)} ${unitGlyph(rule.unit)}）`
  } else if (rule.min !== undefined && rule.min - actualValue > eps) {
    status = 'ng'
    violationAmount = cleanFloat(rule.min - actualValue)
    violationSide = 'below'
    reason = `低於下限 ${formatPreciseNumber(violationAmount)} ${unitGlyph(rule.unit)}（實際 ${formatPreciseNumber(actualValue)} < 下限 ${formatPreciseNumber(rule.min)} ${unitGlyph(rule.unit)}）`
  } else {
    status = 'pass'
    reason = '符合設計規格界限'
  }

  return {
    ruleId: rule.id,
    ruleName: rule.name,
    scope: rule.scope,
    stepId: rule.stepId,
    stepCode: stepMeta.stepCode,
    stepName: stepMeta.stepName,
    sectionId: rule.sectionId,
    status,
    actualValue,
    unit: rule.unit,
    min: rule.min,
    max: rule.max,
    nominal: rule.nominal,
    deltaToNominal,
    violationAmount,
    violationSide,
    reason,
    expressionText: exprText,
    sourceRefs,
  }
}

export function evaluateAllDesignChecks(
  doc: ProfileDocument,
  timeline: ResolvedTimeline | null,
): DesignCheckSummary {
  const rules = doc.designChecks ?? []
  const results = rules.map((r) => evaluateDesignRule(doc, r, timeline))
  const ngCount = results.filter((r) => r.status === 'ng').length
  const needsReviewCount = results.filter((r) => r.status === 'needs_review').length
  const insufficientCount = results.filter((r) => r.status === 'insufficient_data').length
  const referenceOnlyCount = results.filter((r) => r.status === 'reference_only').length
  const passCount = results.filter((r) => r.status === 'pass').length
  const applicableCheckedCount = results.filter((r) => r.status !== 'not_applicable').length
  const finalNgCount = results.filter((r) => r.status === 'ng' && r.scope === 'final').length
  const intermediateNgCount = results.filter((r) => r.status === 'ng' && r.scope !== 'final').length

  // Never report "all passed" when zero applicable checks exist or any NG / review / insufficient remains!
  const allCheckedPassed =
    applicableCheckedCount > 0 &&
    ngCount === 0 &&
    needsReviewCount === 0 &&
    insufficientCount === 0 &&
    passCount > 0

  let statusBanner = '尚未設定設計規格檢查'
  if (ngCount > 0) {
    const parts = [`NG ${ngCount}`]
    if (intermediateNgCount > 0) parts.push(`中間站 ${intermediateNgCount}`)
    if (finalNgCount > 0) parts.push(`Final ${finalNgCount}`)
    if (needsReviewCount > 0) parts.push(`待核對 ${needsReviewCount}`)
    statusBanner = parts.join(' · ')
  } else if (needsReviewCount > 0 || insufficientCount > 0) {
    statusBanner = `待核對 ${needsReviewCount + insufficientCount} · 已通過 ${passCount}`
  } else if (allCheckedPassed) {
    statusBanner = `已檢項目符合 (${passCount}/${applicableCheckedCount})`
  } else if (referenceOnlyCount > 0) {
    statusBanner = `僅供對照 ${referenceOnlyCount} 項（無允收界限）`
  }

  return {
    results,
    ngCount,
    needsReviewCount,
    insufficientCount,
    referenceOnlyCount,
    passCount,
    applicableCheckedCount,
    finalNgCount,
    intermediateNgCount,
    allCheckedPassed,
    statusBanner,
  }
}

export function diffDesignChecks(
  before: DesignCheckSummary,
  after: DesignCheckSummary,
): DesignCheckChangeDelta {
  const prevMap = new Map(before.results.map((r) => [r.ruleId, r]))
  const newNg: DesignCheckResult[] = []
  const persistentNg: DesignCheckResult[] = []
  const resolvedNg: DesignCheckResult[] = []
  const needsReview: DesignCheckResult[] = []

  for (const cur of after.results) {
    const prev = prevMap.get(cur.ruleId)
    if (cur.status === 'ng') {
      if (prev?.status === 'ng') persistentNg.push(cur)
      else newNg.push(cur)
    } else if (cur.status === 'needs_review' || cur.status === 'insufficient_data') {
      needsReview.push(cur)
    }
    if (prev?.status === 'ng' && cur.status !== 'ng') {
      resolvedNg.push(cur)
    }
  }

  const parts: string[] = []
  if (newNg.length) parts.push(`新增 NG ${newNg.length}`)
  if (persistentNg.length) parts.push(`持續 NG ${persistentNg.length}`)
  if (resolvedNg.length) parts.push(`已解除 ${resolvedNg.length}`)
  if (needsReview.length) parts.push(`待核對 ${needsReview.length}`)

  return {
    newNg,
    persistentNg,
    resolvedNg,
    needsReview,
    summaryText: parts.length ? parts.join(' · ') : '設計規格檢查狀態無變化',
  }
}
