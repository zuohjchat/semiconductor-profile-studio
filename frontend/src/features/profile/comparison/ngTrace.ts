import { formatPreciseNumber } from '../document/sem'
import type { ProfileDocument, SpecUnit } from '../document/types'
import type { ResolvedTimeline } from '../process/engine'
import { evaluateAllDesignChecks } from '../process/specChecker'
import type { DesignCheckResult, DesignSpecRule } from '../process/types'
import { formatDeltaNumber, unitGlyph } from './engineeringDiff'
import type { NgCauseEvidence, NgCauseKind, NgDiffCategory, NgDiffEntry, NgDiffSummary } from './types'

function cleanFloat(n: number): number {
  if (Math.abs(n) < 1e-12) return 0
  return Number(n.toPrecision(12))
}

function formatLimits(r?: { min?: number; max?: number; nominal?: number; unit: SpecUnit }): string {
  if (!r) return '無規則'
  const u = unitGlyph(r.unit)
  const parts: string[] = []
  if (r.min !== undefined) parts.push(`≥ ${formatPreciseNumber(r.min)} ${u}`)
  if (r.max !== undefined) parts.push(`≤ ${formatPreciseNumber(r.max)} ${u}`)
  if (r.nominal !== undefined && parts.length === 0) parts.push(`Nom ${formatPreciseNumber(r.nominal)} ${u}`)
  return parts.length ? parts.join(' / ') : '無上下限'
}

function limitsChanged(a?: DesignSpecRule, b?: DesignSpecRule): boolean {
  if (!a || !b) return Boolean(a !== b)
  return a.min !== b.min || a.max !== b.max || a.nominal !== b.nominal || a.unit !== b.unit
}

/**
 * Find the earliest step in compareTimeline where (nodeId, paramKey) designValue diverged from baselineTimeline.
 * Only reports causality when backed by concrete numeric/spec evidence!
 */
function findFirstDivergenceStep(
  baselineTl: ResolvedTimeline | null,
  compareTl: ResolvedTimeline | null,
  nodeId: string,
  paramKey: string,
  upToStepId?: string,
): {
  stepId: string
  stepCode: string
  stepName: string
  nodeName: string
  baseVal?: number
  cmpVal?: number
  unit: SpecUnit
  isManualOverride: boolean
} | null {
  if (!baselineTl || !compareTl) return null
  const baseById = new Map(baselineTl.steps.map((s) => [s.stepId, s]))
  for (const cs of compareTl.steps) {
    const bs = baseById.get(cs.stepId)
    const bNode = bs?.after.nodes[nodeId]
    const cNode = cs.after.nodes[nodeId]
    const bSpec = bNode?.specs?.[paramKey]
    const cSpec = cNode?.specs?.[paramKey]
    const bVal = bSpec?.designValue
    const cVal = cSpec?.designValue
    if (bVal !== cVal || bSpec?.unit !== cSpec?.unit) {
      return {
        stepId: cs.stepId,
        stepCode: cs.stepCode,
        stepName: cs.stepName,
        nodeName: cNode?.name ?? bNode?.name ?? nodeId,
        baseVal: bVal,
        cmpVal: cVal,
        unit: cSpec?.unit ?? bSpec?.unit ?? 'nm',
        isManualOverride: cs.mode === 'manual_override',
      }
    }
    if (upToStepId && cs.stepId === upToStepId) break
  }
  return null
}

export function computeNgDiffAndTrace(
  baselineDoc: ProfileDocument,
  compareDoc: ProfileDocument,
  baselineTl: ResolvedTimeline | null,
  compareTl: ResolvedTimeline | null,
): { entries: NgDiffEntry[]; summary: NgDiffSummary } {
  const baseSummary = evaluateAllDesignChecks(baselineDoc, baselineTl)
  const cmpSummary = evaluateAllDesignChecks(compareDoc, compareTl)

  const baseResultMap = new Map<string, DesignCheckResult>(baseSummary.results.map((r) => [r.ruleId, r]))
  const baseRuleMap = new Map<string, DesignSpecRule>((baselineDoc.designChecks ?? []).map((r) => [r.id, r]))
  const cmpRuleMap = new Map<string, DesignSpecRule>((compareDoc.designChecks ?? []).map((r) => [r.id, r]))

  const entries: NgDiffEntry[] = []
  const directSourceKeys = new Set<string>()
  let downstreamNgCount = 0

  for (const cmpRes of cmpSummary.results) {
    if (cmpRes.status === 'not_applicable') continue
    const baseRes = baseResultMap.get(cmpRes.ruleId)
    const baseRule = baseRuleMap.get(cmpRes.ruleId)
    const cmpRule = cmpRuleMap.get(cmpRes.ruleId)
    const baseStatus = baseRes?.status ?? 'not_applicable'

    let category: NgDiffCategory = 'pass_unchanged'
    if (cmpRes.status === 'ng') {
      category = baseStatus === 'ng' ? 'persistent_ng' : 'new_ng'
    } else if (baseStatus === 'ng' && cmpRes.status === 'pass') {
      category = 'resolved_ng'
    } else if (cmpRes.status === 'needs_review') {
      category = 'needs_review'
    } else if (cmpRes.status === 'insufficient_data') {
      category = 'insufficient_data'
    }

    const delta =
      baseRes?.actualValue !== undefined && cmpRes.actualValue !== undefined
        ? cleanFloat(cmpRes.actualValue - baseRes.actualValue)
        : undefined
    const deltaDisplay = delta !== undefined ? formatDeltaNumber(delta, cmpRes.unit) : undefined

    const rootCauseChain: NgCauseEvidence[] = []
    const targetNodeIds = [...new Set(cmpRes.sourceRefs.map((s) => s.nodeId).filter((x): x is string => Boolean(x)))]
    let causeKind: NgCauseKind = 'unknown'
    let causeSummary = cmpRes.reason

    const specChanged = limitsChanged(baseRule, cmpRule)
    const valChanged = delta !== undefined && Math.abs(delta) > 1e-9

    if (category === 'insufficient_data') {
      causeKind = 'missing_data'
      causeSummary = cmpRes.reason
    } else if (category === 'needs_review') {
      const hasManual = compareTl?.steps.some((s) => s.mode === 'manual_override' && s.syncState === 'needs_review')
      causeKind = hasManual ? 'manual_override' : 'missing_data'
      causeSummary = cmpRes.reason
    } else if (category === 'resolved_ng') {
      causeKind = 'resolved'
      causeSummary = specChanged && !valChanged
        ? `規格界限調整（${formatLimits(baseRule)} → ${formatLimits(cmpRule)}），原 NG 已解除`
        : `工程值改善（${deltaDisplay ?? ''}），原 NG 已解除`
    } else if (specChanged && !valChanged) {
      causeKind = 'spec_version_change'
      causeSummary = `工程值未變，規格界限由「${formatLimits(baseRule)}」變更為「${formatLimits(cmpRule)}」`
      rootCauseChain.push({
        stepId: cmpRes.stepId,
        stepCode: cmpRes.stepCode,
        description: '規格版本 / 允收界限變更',
        evidence: `${formatLimits(baseRule)} → ${formatLimits(cmpRule)}`,
      })
    } else if (valChanged || category === 'new_ng' || category === 'persistent_ng') {
      // Trace each sourceRef back to its earliest diverging step!
      let tracedUpstream = false
      let tracedDirect = false
      let tracedManual = false
      for (const sr of cmpRes.sourceRefs) {
        if (!sr.nodeId || !sr.paramKey) continue
        const div = findFirstDivergenceStep(baselineTl, compareTl, sr.nodeId, sr.paramKey, cmpRes.stepId)
        if (!div) continue
        const srcKey = `${div.stepId}:${sr.nodeId}:${sr.paramKey}`
        directSourceKeys.add(srcKey)
        const valText = `${div.baseVal ?? '—'} → ${div.cmpVal ?? '—'} ${unitGlyph(div.unit)}`
        if (div.isManualOverride) {
          tracedManual = true
          rootCauseChain.push({
            stepId: div.stepId, stepCode: div.stepCode, stepName: div.stepName,
            nodeId: sr.nodeId, nodeName: div.nodeName, paramKey: sr.paramKey,
            description: `人工覆寫站點 ${div.stepCode} ${div.stepName}`,
            evidence: `${div.nodeName}.${sr.paramKey}: ${valText}`,
          })
        } else if (cmpRes.scope === 'final' || (cmpRes.stepId && div.stepId !== cmpRes.stepId)) {
          tracedUpstream = true
          rootCauseChain.push({
            stepId: div.stepId, stepCode: div.stepCode, stepName: div.stepName,
            nodeId: sr.nodeId, nodeName: div.nodeName, paramKey: sr.paramKey,
            description: `上游站點 ${div.stepCode} ${div.stepName} 直接修改連動`,
            evidence: `${div.nodeName}.${sr.paramKey}: ${valText}（後續移除/沉積設定未變）`,
          })
        } else {
          tracedDirect = true
          rootCauseChain.push({
            stepId: div.stepId, stepCode: div.stepCode, stepName: div.stepName,
            nodeId: sr.nodeId, nodeName: div.nodeName, paramKey: sr.paramKey,
            description: `本站 ${div.stepCode} 直接修改`,
            evidence: `${div.nodeName}.${sr.paramKey}: ${valText}`,
          })
        }
      }
      if (tracedManual) {
        causeKind = 'manual_override'
        causeSummary = `上游人工覆寫站導致（${rootCauseChain.map((c) => c.evidence).join('；')}）`
      } else if (tracedUpstream) {
        causeKind = 'upstream_propagation'
        if (category === 'new_ng' || category === 'persistent_ng') downstreamNgCount++
        causeSummary = `上游連動超限：${rootCauseChain.map((c) => `${c.stepCode ?? ''} ${c.evidence}`).join('；')}`
      } else if (tracedDirect) {
        causeKind = 'direct_edit'
        causeSummary = `本站直接修改：${rootCauseChain.map((c) => c.evidence).join('；')}`
      } else if (specChanged) {
        causeKind = 'spec_version_change'
        causeSummary = `規格界限變更（${formatLimits(baseRule)} → ${formatLimits(cmpRule)}）`
      } else {
        causeKind = 'unknown'
        causeSummary = `${cmpRes.reason}（查無明確上游變更依據，不自行推論因果）`
      }
    }

    entries.push({
      ruleId: cmpRes.ruleId,
      ruleName: cmpRes.ruleName,
      scope: cmpRes.scope,
      stepId: cmpRes.stepId,
      stepCode: cmpRes.stepCode,
      sectionId: cmpRes.sectionId,
      category,
      causeKind,
      causeSummary,
      baselineStatus: baseStatus,
      compareStatus: cmpRes.status,
      baselineValue: baseRes?.actualValue,
      compareValue: cmpRes.actualValue,
      unit: cmpRes.unit,
      delta,
      deltaDisplay,
      violationAmount: cmpRes.violationAmount,
      violationSide: cmpRes.violationSide,
      baselineLimitsText: formatLimits(baseRule),
      compareLimitsText: formatLimits(cmpRule),
      rootCauseChain,
      targetNodeIds,
    })
  }

  const newNg = entries.filter((e) => e.category === 'new_ng').length
  const persistentNg = entries.filter((e) => e.category === 'persistent_ng').length
  const resolvedNg = entries.filter((e) => e.category === 'resolved_ng').length
  const needsReview = entries.filter((e) => e.category === 'needs_review').length
  const insufficientData = entries.filter((e) => e.category === 'insufficient_data').length
  const directEditCount = directSourceKeys.size

  const parts: string[] = []
  if (newNg) parts.push(`新增 NG ${newNg}`)
  if (persistentNg) parts.push(`持續 NG ${persistentNg}`)
  if (resolvedNg) parts.push(`已解除 NG ${resolvedNg}`)
  if (needsReview) parts.push(`待確認 ${needsReview}`)
  if (insufficientData) parts.push(`資料不足 ${insufficientData}`)
  const banner = parts.length ? parts.join(' · ') : '無新增工程規格異常'

  return {
    entries,
    summary: {
      newNg,
      persistentNg,
      resolvedNg,
      needsReview,
      insufficientData,
      directEditCount,
      downstreamNgCount,
      banner,
    },
  }
}
