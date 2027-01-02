import { formatPreciseNumber } from '../document/sem'
import type { ProfileDocument, SpecUnit } from '../document/types'
import type { ResolvedTimeline } from '../process/engine'
import { evaluateAllDesignChecks } from '../process/specChecker'
import type { DesignCheckResult, DesignSpecRule } from '../process/types'
import { classifySpecChange, formatDeltaNumber, normalizedLimitsEquivalent, normalizeEngineeringPair, unitGlyph } from './engineeringDiff'
import { buildVersionDiffs, formatLimits, pairDesignRules, ruleVersion } from './rulePairing'
import type {
  DesignCheckVersionDiff,
  NgCauseEvidence,
  NgCauseKind,
  NgDiffCategory,
  NgDiffEntry,
  NgDiffSummary,
  SpecMappingStatus,
} from './types'

function cleanFloat(n: number): number {
  if (Math.abs(n) < 1e-12) return 0
  return Number(n.toPrecision(12))
}

export { computeDesignCheckVersionDiffs } from './rulePairing'

/**
 * Find the earliest step in compareTimeline where (nodeId, paramKey) designValue diverged from baselineTimeline.
 * Only reports causality when backed by concrete numeric/spec evidence, after unit normalization!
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
    const pair = normalizeEngineeringPair(
      bVal !== undefined ? { value: bVal, unit: bSpec!.unit } : undefined,
      cVal !== undefined ? { value: cVal, unit: cSpec!.unit } : undefined,
    )
    const incompatibleUnits = bVal !== undefined && cVal !== undefined && !pair
    const diverged = pair
      ? Math.abs(pair.delta) > 1e-9 * Math.max(1, Math.abs(pair.baseValue), Math.abs(pair.compareValue))
      : (bVal !== cVal && !incompatibleUnits)
    if (diverged || bSpec?.unit !== cSpec?.unit) {
      if (incompatibleUnits) continue // Different physical quantities: never claim numeric causality
      return {
        stepId: cs.stepId,
        stepCode: cs.stepCode,
        stepName: cs.stepName,
        nodeName: cNode?.name ?? bNode?.name ?? nodeId,
        baseVal: pair?.baseValue ?? bVal,
        cmpVal: pair?.compareValue ?? cVal,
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
): { entries: NgDiffEntry[]; summary: NgDiffSummary; versionDiffs: DesignCheckVersionDiff[] } {
  const baseSummary = evaluateAllDesignChecks(baselineDoc, baselineTl)
  const cmpSummary = evaluateAllDesignChecks(compareDoc, compareTl)

  const baseResultMap = new Map<string, DesignCheckResult>(baseSummary.results.map((r) => [r.ruleId, r]))
  const cmpResultMap = new Map<string, DesignCheckResult>(cmpSummary.results.map((r) => [r.ruleId, r]))
  const pairs = pairDesignRules(baselineDoc.designChecks ?? [], compareDoc.designChecks ?? [])

  const entries: NgDiffEntry[] = []
  const directSourceKeys = new Set<string>()
  let downstreamNgCount = 0
  let missingSpecCount = 0
  let addedSpecCount = 0
  let disabledSpecCount = 0
  let unmatchedSpecCount = 0

  for (const pair of pairs) {
    const { base: baseRule, cmp: cmpRule } = pair
    const baseRes = baseRule ? baseResultMap.get(baseRule.id) : undefined
    const cmpRes = cmpRule ? cmpResultMap.get(cmpRule.id) : undefined
    const baseStatus = baseRes?.status ?? 'not_applicable'
    const cmpStatus = cmpRes?.status ?? 'not_applicable'
    const bothInapplicable = baseStatus === 'not_applicable' && cmpStatus === 'not_applicable'
    if (bothInapplicable && pair.status === 'matched') continue

    const limitsEquivalent = normalizedLimitsEquivalent(baseRule, cmpRule)
    const versionOrSourceChanged = Boolean(
      baseRule && cmpRule && (ruleVersion(baseRule) ?? '') !== (ruleVersion(cmpRule) ?? ''),
    )
    const unitExpressionChanged = Boolean(baseRule && cmpRule && baseRule.unit !== cmpRule.unit)
    const numericPair = normalizeEngineeringPair(
      baseRes ? { value: baseRes.actualValue, unit: baseRes.unit ?? baseRule?.unit } : undefined,
      cmpRes ? { value: cmpRes.actualValue, unit: cmpRes.unit ?? cmpRule?.unit } : undefined,
    )
    const delta = numericPair?.delta
    const deltaDisplay = delta !== undefined && cmpRes
      ? formatDeltaNumber(delta, cmpRes.unit)
      : numericPair === null && baseRes && cmpRes
        ? '無法定量比較（單位量綱不符）'
        : undefined

    let category: NgDiffCategory = 'pass_unchanged'
    let specMappingStatus: SpecMappingStatus = pair.status
    let causeKind: NgCauseKind = 'unknown'
    let causeSummary = cmpRes?.reason ?? baseRes?.reason ?? ''
    const rootCauseChain: NgCauseEvidence[] = []
    const targetNodeIds = [...new Set((cmpRes?.sourceRefs ?? baseRes?.sourceRefs ?? []).map((s) => s.nodeId).filter((x): x is string => Boolean(x)))]

    if (pair.status === 'missing_spec') {
      missingSpecCount++
      category = 'needs_review'
      causeKind = 'missing_data'
      causeSummary = `比較方案缺少原有規格「${baseRule?.name ?? baseRule?.id}」${baseStatus === 'ng' ? '（原為 NG，不得以合格或解除呈現）' : ''}，需人工核對或補回規則`
    } else if (pair.status === 'unmatched_spec') {
      unmatchedSpecCount++
      category = 'needs_review'
      causeKind = 'missing_data'
      causeSummary = '雙方規格無法可靠對應（識別與來源證據不足），列為待核對，不猜測配對也算差額'
    } else if (pair.status === 'added_spec') {
      addedSpecCount++
      category = 'needs_review'
      causeKind = 'missing_data'
      causeSummary = `比較方案新增規格「${cmpRule?.name ?? cmpRule?.id}」，無基準對照，需人工核對`
    } else if (cmpRule?.enabled === false && baseStatus !== 'not_applicable') {
      disabledSpecCount++
      category = 'needs_review'
      specMappingStatus = 'disabled_spec'
      causeKind = 'missing_data'
      causeSummary = `比較方案停用原有規格「${baseRule?.name ?? baseRule?.id}」${baseStatus === 'ng' ? '（原為 NG，停用不代表解除）' : ''}，需人工核對`
    } else if (baseRule?.enabled === false && cmpStatus !== 'not_applicable') {
      disabledSpecCount++
      category = 'needs_review'
      specMappingStatus = 'disabled_spec'
      causeKind = 'missing_data'
      causeSummary = '基準規則已停用而比較版啟用，需人工核對生效版本與影響'
    } else if (cmpRes?.status === 'not_applicable') {
      continue
    } else {
      if (cmpRes!.status === 'ng') {
        category = baseStatus === 'ng' ? 'persistent_ng' : 'new_ng'
      } else if (baseStatus === 'ng' && cmpRes!.status === 'pass') {
        category = 'resolved_ng'
      } else if (cmpRes!.status === 'needs_review') {
        category = 'needs_review'
      } else if (cmpRes!.status === 'insufficient_data') {
        category = 'insufficient_data'
      }

      const specChanged = !limitsEquivalent
      const valChanged = delta !== undefined && Math.abs(delta) > 1e-9 * Math.max(1, Math.abs(numericPair!.baseValue), Math.abs(numericPair!.compareValue))
      const specChangeKind = classifySpecChange({
        valueChanged: valChanged,
        limitsEquivalent,
        versionOrSourceChanged,
        unitExpressionChanged,
      })

      if (category === 'insufficient_data') {
        causeKind = 'missing_data'
        causeSummary = cmpRes!.reason
      } else if (category === 'needs_review') {
        const hasManual = compareTl?.steps.some((s) => s.mode === 'manual_override' && s.syncState === 'needs_review')
        causeKind = hasManual ? 'manual_override' : 'missing_data'
        causeSummary = cmpRes!.reason
      } else if (category === 'resolved_ng') {
        causeKind = 'resolved'
        causeSummary = specChanged && !valChanged
          ? `規格界限調整（${formatLimits(baseRule)} → ${formatLimits(cmpRule)}），原 NG 已解除`
          : `工程值改善（${deltaDisplay ?? ''}），原 NG 已解除`
      } else if (specChangeKind === 'version_only') {
        causeKind = 'spec_version_change'
        causeSummary = `純 Design Check 版本變動（${ruleVersion(baseRule) ?? '—'} → ${ruleVersion(cmpRule) ?? '—'}），工程值與規格界限均未變`
        rootCauseChain.push({
          stepId: cmpRes!.stepId,
          stepCode: cmpRes!.stepCode,
          description: 'Design Check 版本 / 來源識別變更',
          evidence: `${ruleVersion(baseRule) ?? '—'} → ${ruleVersion(cmpRule) ?? '—'}`,
        })
      } else if (specChangeKind === 'unit_expression_only') {
        causeKind = 'unknown'
        causeSummary = `純單位表達差異（${unitGlyph(baseRule!.unit)} ↔ ${unitGlyph(cmpRule!.unit)}），經換算後工程值與界限等效`
      } else if (specChanged && !valChanged) {
        causeKind = 'spec_version_change'
        causeSummary = `工程值未變，規格界限由「${formatLimits(baseRule)}」變更為「${formatLimits(cmpRule)}」`
        rootCauseChain.push({
          stepId: cmpRes!.stepId,
          stepCode: cmpRes!.stepCode,
          description: '規格版本 / 允收界限變更',
          evidence: `${formatLimits(baseRule)} → ${formatLimits(cmpRule)}`,
        })
      } else if (valChanged || category === 'new_ng' || category === 'persistent_ng') {
        // Trace each sourceRef back to its earliest diverging step with concrete evidence!
        let tracedUpstream = false
        let tracedDirect = false
        let tracedManual = false
        for (const sr of cmpRes!.sourceRefs) {
          if (!sr.nodeId || !sr.paramKey) continue
          const div = findFirstDivergenceStep(baselineTl, compareTl, sr.nodeId, sr.paramKey, cmpRes!.stepId)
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
          } else if (cmpRes!.scope === 'final' || (cmpRes!.stepId && div.stepId !== cmpRes!.stepId)) {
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
          causeSummary = `${cmpRes!.reason}（查無明確上游變更依據，不自行推論因果）`
        }
      }

      entries.push({
        ruleId: cmpRes!.ruleId,
        ruleName: cmpRes!.ruleName,
        scope: cmpRes!.scope,
        stepId: cmpRes!.stepId,
        stepCode: cmpRes!.stepCode,
        sectionId: cmpRes!.sectionId,
        category,
        causeKind,
        causeSummary,
        baselineStatus: baseStatus,
        compareStatus: cmpStatus,
        baselineValue: numericPair?.baseValue ?? baseRes?.actualValue,
        compareValue: cmpRes!.actualValue,
        unit: cmpRes!.unit,
        delta,
        deltaDisplay,
        violationAmount: cmpRes!.violationAmount,
        violationSide: cmpRes!.violationSide,
        baselineLimitsText: formatLimits(baseRule),
        compareLimitsText: formatLimits(cmpRule),
        baselineSpecVersion: ruleVersion(baseRule),
        compareSpecVersion: ruleVersion(cmpRule),
        specChangeKind,
        specMappingStatus,
        rootCauseChain,
        targetNodeIds,
      })
      continue
    }

    entries.push({
      ruleId: cmpRule?.id ?? baseRule!.id,
      ruleName: cmpRule?.name ?? baseRule!.name,
      scope: cmpRule?.scope ?? baseRule!.scope,
      stepId: cmpRule?.stepId ?? baseRule!.stepId,
      stepCode: cmpRes?.stepCode ?? baseRes?.stepCode,
      sectionId: cmpRes?.sectionId ?? baseRes?.sectionId,
      category,
      causeKind,
      causeSummary,
      baselineStatus: baseStatus,
      compareStatus: cmpStatus,
      baselineValue: numericPair?.baseValue ?? baseRes?.actualValue,
      compareValue: cmpRes?.actualValue,
      unit: cmpRes?.unit ?? baseRes?.unit ?? cmpRule?.unit ?? baseRule!.unit,
      delta,
      deltaDisplay,
      violationAmount: cmpRes?.violationAmount ?? baseRes?.violationAmount,
      violationSide: cmpRes?.violationSide ?? baseRes?.violationSide,
      baselineLimitsText: formatLimits(baseRule),
      compareLimitsText: cmpRule?.enabled === false ? `${formatLimits(cmpRule)}（已停用）` : formatLimits(cmpRule),
      baselineSpecVersion: ruleVersion(baseRule),
      compareSpecVersion: ruleVersion(cmpRule),
      specChangeKind: classifySpecChange({
        limitsEquivalent, versionOrSourceChanged, unitExpressionChanged,
      }),
      specMappingStatus,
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
  const missingParts: string[] = []
  if (missingSpecCount) missingParts.push(`缺少原有規格 ${missingSpecCount}`)
  if (disabledSpecCount) missingParts.push(`停用 ${disabledSpecCount}`)
  if (unmatchedSpecCount) missingParts.push(`無法對應 ${unmatchedSpecCount}`)
  if (addedSpecCount) missingParts.push(`新增規格 ${addedSpecCount}`)
  const detail = missingParts.length ? `（${missingParts.join(' · ')}）` : ''
  const banner = parts.length ? `${parts.join(' · ')}${detail}` : '無新增工程規格異常'

  return {
    entries,
    summary: {
      newNg,
      persistentNg,
      resolvedNg,
      needsReview,
      insufficientData,
      missingSpecCount,
      addedSpecCount,
      disabledSpecCount,
      unmatchedSpecCount,
      directEditCount,
      downstreamNgCount,
      banner,
    },
    versionDiffs: buildVersionDiffs(pairs, baseResultMap, cmpResultMap),
  }
}
