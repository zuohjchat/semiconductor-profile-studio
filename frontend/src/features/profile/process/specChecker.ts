import type { Artboard, ProfileDocument, ProfileNode, SpecUnit } from '../document/types'
import { formatPreciseNumber } from '../document/sem'
import { areUnitsCompatible, convertUnitValue } from '../commands/wave2Handlers'
import type { ResolvedTimeline } from './engine'
import {
  evaluateDistanceOnSnapshot,
  validateCrossLayerConsistency,
  validateDesignSpecRule,
} from './specValidator'
import type {
  DesignCheckChangeDelta,
  DesignCheckResult,
  DesignCheckSourceRef,
  DesignCheckStatus,
  DesignCheckSummary,
  DesignFeatureRef,
  DesignSpecRule,
} from './types'

export { validateDesignSpecRule }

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
  if (scope === 'single_doc') {
    const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0]
    return { nodes: doc.nodes, trusted: true, artboard: ab }
  }
  if (!timeline) {
    const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0]
    return {
      nodes: {},
      trusted: false,
      untrustedReason: '文件尚未建立製程 Flow，無法取得指定站點或 Final 工程資料',
      artboard: ab,
    }
  }
  const secDef = doc.processFlow?.sections.find((s) => s.id === timeline.sectionId)
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0]
  if (scope === 'final') {
    const fv = timeline.finalView
    return {
      nodes: fv.snapshot.nodes,
      trusted: fv.isComplete,
      untrustedReason: fv.gapSummary || (fv.isComplete ? undefined : 'Final 流程尚未完整確認，不可宣告合格'),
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
  const trusted = scope === 'step_before' ? st.beforeTrusted : st.trusted && !st.isPending && !st.commandError
  return {
    nodes: snap.nodes,
    trusted,
    untrustedReason: scope === 'step_before'
      ? (st.beforeTrusted ? undefined : '上游站點尚有缺口或未確認，進站狀態待核對')
      : (st.commandError ?? st.syncReason),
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
  allowUntrustedReference = false,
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

  const termStepId = ref.stepId ?? rule.stepId
  let termScope: DesignSpecRule['scope']
  if (ref.phase === 'before') {
    termScope = 'step_before'
  } else if (ref.phase === 'after') {
    termScope = 'step_after'
  } else if (ref.stepId) {
    termScope = rule.scope === 'step_before' && ref.stepId === rule.stepId ? 'step_before' : 'step_after'
  } else {
    termScope = rule.scope
  }

  if (!timeline && (termScope !== 'single_doc' || ref.stepId || ref.phase)) {
    return {
      ok: false,
      status: 'insufficient_data',
      reason: '文件尚未建立製程 Flow，無法讀取指定站點或 Final 工程來源',
      sourceRef: { stepId: termStepId, nodeId: ref.nodeId, paramKey: ref.paramKey, label: ref.label || ref.nodeId || '缺少製程 Flow' },
    }
  }

  const ctx = resolveSnapshotForRule(doc, timeline, termScope, termStepId)
  const stepResolved = termStepId ? timeline?.byStepId[termStepId] : undefined
  const nodeCreatedAtThisStep = Boolean(
    termScope === 'step_after' &&
    ref.nodeId &&
    stepResolved &&
    !stepResolved.commandError &&
    !stepResolved.isPending &&
    stepResolved.delta.addedIds.includes(ref.nodeId),
  )
  if (!ctx.trusted && !nodeCreatedAtThisStep && !allowUntrustedReference) {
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

  const makeEarly = (status: DesignCheckStatus, reason: string, expr = rule.name || '', refs: DesignCheckSourceRef[] = []): DesignCheckResult => ({
    ruleId: rule.id, ruleName: rule.name || '未命名規則', scope: rule.scope, stepId: rule.stepId,
    stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
    status, unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
    reason, expressionText: expr, sourceRefs: refs,
  })

  if (rule.enabled === false) return makeEarly('not_applicable', '此規則已停用')
  if (!timeline && rule.scope !== 'single_doc') {
    return makeEarly('insufficient_data', '文件尚未建立製程 Flow，無法評估指定站點或 Final 設計規格（單圖規則不受影響）')
  }
  if (rule.sectionId && timeline && rule.sectionId !== timeline.sectionId) {
    return makeEarly('not_applicable', `規則屬於其他切面 (${rule.sectionId})`)
  }
  if (timeline?.cycleStepIds && timeline.cycleStepIds.length > 0 && rule.scope !== 'single_doc') {
    return makeEarly('needs_review', `製程流程存在循環依賴（${timeline.cycleStepIds.join(' → ')}），無法判定合格`)
  }

  const structuralErr = validateDesignSpecRule(rule)
  if (structuralErr) return makeEarly('insufficient_data', structuralErr)

  const consistencyErr = validateCrossLayerConsistency(rule)
  if (consistencyErr) return makeEarly('needs_review', consistencyErr)

  const finalIncomplete = Boolean(rule.scope === 'final' && timeline && !timeline.finalView.isComplete)
  let actualValue: number
  let exprText: string
  let sourceRefs: DesignCheckSourceRef[]

  if (rule.exprKind === 'distance') {
    const ctx = resolveSnapshotForRule(doc, timeline, rule.scope, rule.stepId)
    const dist = evaluateDistanceOnSnapshot(ctx, rule)
    if (!dist.ok) return makeEarly(dist.status, dist.reason)
    actualValue = dist.value
    exprText = dist.expr
    sourceRefs = dist.sources
  } else {
    let acc = 0
    const pieces: string[] = []
    sourceRefs = []
    for (let i = 0; i < rule.terms.length; i++) {
      const term = rule.terms[i]
      const res = resolveSingleTerm(doc, timeline, rule, term.ref)
      if (!res.ok) {
        if (res.sourceRef) sourceRefs.push(res.sourceRef)
        let refValText = ''
        if (finalIncomplete && timeline?.finalView.lastValidStepId) {
          const refTry = resolveSingleTerm(doc, timeline, rule, term.ref, true)
          if (refTry.ok) {
            refValText = `（最近有效站 ${timeline.finalView.lastValidStepCode ?? ''} 參考值：${formatPreciseNumber(refTry.valueInTargetUnit)} ${unitGlyph(rule.unit)}）`
          }
        }
        return makeEarly(res.status, `${res.reason}${refValText}`, pieces.join(' '), sourceRefs)
      }
      acc = cleanFloat(acc + term.sign * res.valueInTargetUnit)
      sourceRefs.push(res.sourceRef)
      if (i === 0) pieces.push(term.sign < 0 ? `− ${res.exprPiece}` : res.exprPiece)
      else pieces.push(term.sign < 0 ? `− ${res.exprPiece}` : `+ ${res.exprPiece}`)
    }
    actualValue = acc
    exprText = `${pieces.join(' ')} = ${formatPreciseNumber(actualValue)} ${unitGlyph(rule.unit)}`.trim()
  }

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
  } else if (finalIncomplete) {
    status = 'needs_review'
    reason = `${timeline?.finalView.gapSummary || '流程尚有未確認站點'}，不可宣告 Final 合格（目前已知參考值：${formatPreciseNumber(actualValue)} ${unitGlyph(rule.unit)}）`
  } else {
    status = 'pass'
    reason = '符合設計規格界限'
  }

  return {
    ruleId: rule.id, ruleName: rule.name, scope: rule.scope, stepId: rule.stepId,
    stepCode: stepMeta.stepCode, stepName: stepMeta.stepName, sectionId: rule.sectionId,
    status, actualValue, unit: rule.unit, min: rule.min, max: rule.max, nominal: rule.nominal,
    deltaToNominal, violationAmount, violationSide, reason, expressionText: exprText, sourceRefs,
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

  const allCheckedPassed =
    applicableCheckedCount > 0 && ngCount === 0 && needsReviewCount === 0 && insufficientCount === 0 && passCount > 0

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
    results, ngCount, needsReviewCount, insufficientCount, referenceOnlyCount,
    passCount, applicableCheckedCount, finalNgCount, intermediateNgCount, allCheckedPassed, statusBanner,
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
    if (prev?.status === 'ng' && cur.status !== 'ng') resolvedNg.push(cur)
  }

  const parts: string[] = []
  if (newNg.length) parts.push(`新增 NG ${newNg.length}`)
  if (persistentNg.length) parts.push(`持續 NG ${persistentNg.length}`)
  if (resolvedNg.length) parts.push(`已解除 ${resolvedNg.length}`)
  if (needsReview.length) parts.push(`待核對 ${needsReview.length}`)

  return {
    newNg, persistentNg, resolvedNg, needsReview,
    summaryText: parts.length ? parts.join(' · ') : '設計規格檢查狀態無變化',
  }
}
