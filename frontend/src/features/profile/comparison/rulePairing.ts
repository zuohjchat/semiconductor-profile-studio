import { formatPreciseNumber } from '../document/sem'
import type { ProfileDocument, SpecUnit } from '../document/types'
import type { ResolvedTimeline } from '../process/engine'
import { evaluateAllDesignChecks } from '../process/specChecker'
import type { DesignCheckResult, DesignSpecRule } from '../process/types'
import { classifySpecChange, normalizedLimitsEquivalent, normalizeEngineeringPair, unitGlyph } from './engineeringDiff'
import type { DesignCheckVersionDiff, SpecChangeKind, SpecMappingStatus } from './types'

export interface RulePair {
  key: string
  base?: DesignSpecRule
  cmp?: DesignSpecRule
  status: SpecMappingStatus
}

export function formatLimits(r?: { min?: number; max?: number; nominal?: number; unit: SpecUnit }): string {
  if (!r) return '無規則'
  const u = unitGlyph(r.unit)
  const parts: string[] = []
  if (r.min !== undefined) parts.push(`≥ ${formatPreciseNumber(r.min)} ${u}`)
  if (r.max !== undefined) parts.push(`≤ ${formatPreciseNumber(r.max)} ${u}`)
  if (r.nominal !== undefined && parts.length === 0) parts.push(`Nom ${formatPreciseNumber(r.nominal)} ${u}`)
  return parts.length ? parts.join(' / ') : '無上下限'
}

export function ruleVersion(r?: DesignSpecRule): string | undefined {
  return r?.version ?? r?.sourceRef
}

function ruleSignature(r: DesignSpecRule): string {
  return JSON.stringify({
    sourceRef: r.sourceRef,
    name: r.name,
    scope: r.scope,
    stepId: r.stepId,
    sectionId: r.sectionId,
    exprKind: r.exprKind,
    terms: r.terms,
  })
}

/** Pair design-check rules only on reliable identity: exact rule ID or identical structural signature with sourceRef. */
export function pairDesignRules(baseRules: DesignSpecRule[], cmpRules: DesignSpecRule[]): RulePair[] {
  const pairs: RulePair[] = []
  const usedBase = new Set<string>()
  const usedCmp = new Set<string>()
  const cmpById = new Map(cmpRules.map((r) => [r.id, r]))

  for (const b of baseRules) {
    const c = cmpById.get(b.id)
    if (c && !usedCmp.has(c.id)) {
      pairs.push({ key: b.id, base: b, cmp: c, status: 'matched' })
      usedBase.add(b.id)
      usedCmp.add(c.id)
    }
  }

  const cmpBySignature = new Map<string, DesignSpecRule[]>()
  for (const c of cmpRules) {
    if (usedCmp.has(c.id) || !c.sourceRef?.trim()) continue
    const sig = ruleSignature(c)
    const arr = cmpBySignature.get(sig) ?? []
    arr.push(c)
    cmpBySignature.set(sig, arr)
  }
  for (const b of baseRules) {
    if (usedBase.has(b.id) || !b.sourceRef?.trim()) continue
    const cands = (cmpBySignature.get(ruleSignature(b)) ?? []).filter((c) => !usedCmp.has(c.id))
    if (cands.length === 1) {
      const c = cands[0]
      pairs.push({ key: `${b.id}~${c.id}`, base: b, cmp: c, status: 'matched' })
      usedBase.add(b.id)
      usedCmp.add(c.id)
    }
  }

  const restBase = baseRules.filter((r) => !usedBase.has(r.id))
  const restCmp = cmpRules.filter((r) => !usedCmp.has(r.id))
  const matchedRestBase = new Set<string>()
  const matchedRestCmp = new Set<string>()
  for (const b of restBase) {
    const plausible = restCmp.filter(
      (c) =>
        !matchedRestCmp.has(c.id) &&
        ((b.sourceRef && c.sourceRef && b.sourceRef === c.sourceRef) ||
          (b.name === c.name && b.scope === c.scope && b.stepId === c.stepId)),
    )
    if (plausible.length === 1) {
      const c = plausible[0]
      pairs.push({ key: `${b.id}!${c.id}`, base: b, cmp: c, status: 'unmatched_spec' })
      matchedRestBase.add(b.id)
      matchedRestCmp.add(c.id)
    }
  }
  for (const b of restBase) {
    if (matchedRestBase.has(b.id)) continue
    pairs.push({ key: `base:${b.id}`, base: b, status: 'missing_spec' })
  }
  for (const c of restCmp) {
    if (matchedRestCmp.has(c.id)) continue
    pairs.push({ key: `cmp:${c.id}`, cmp: c, status: 'added_spec' })
  }
  return pairs
}

/** Preserve version / source-ref changes even when engineering values and limits are identical. */
export function computeDesignCheckVersionDiffs(
  baselineDoc: ProfileDocument,
  compareDoc: ProfileDocument,
  baselineTl: ResolvedTimeline | null,
  compareTl: ResolvedTimeline | null,
): DesignCheckVersionDiff[] {
  const baseResults = new Map(evaluateAllDesignChecks(baselineDoc, baselineTl).results.map((r) => [r.ruleId, r]))
  const cmpResults = new Map(evaluateAllDesignChecks(compareDoc, compareTl).results.map((r) => [r.ruleId, r]))
  return buildVersionDiffs(
    pairDesignRules(baselineDoc.designChecks ?? [], compareDoc.designChecks ?? []),
    baseResults,
    cmpResults,
  )
}

export function buildVersionDiffs(
  pairs: RulePair[],
  baseResults: Map<string, DesignCheckResult>,
  cmpResults: Map<string, DesignCheckResult>,
): DesignCheckVersionDiff[] {
  const diffs: DesignCheckVersionDiff[] = []
  for (const pair of pairs) {
    const { base, cmp } = pair
    if (!base && !cmp) continue
    const limitsEquivalent = normalizedLimitsEquivalent(base, cmp)
    const versionOrSourceChanged = Boolean(base && cmp && (ruleVersion(base) ?? '') !== (ruleVersion(cmp) ?? ''))
    const unitExpressionChanged = Boolean(base && cmp && base.unit !== cmp.unit)
    const numericPair = normalizeEngineeringPair(
      base ? { value: baseResults.get(base.id)?.actualValue, unit: base.unit } : undefined,
      cmp ? { value: cmpResults.get(cmp.id)?.actualValue, unit: cmp.unit } : undefined,
    )
    const valueChanged = Boolean(
      numericPair && Math.abs(numericPair.delta) > 1e-9 * Math.max(1, Math.abs(numericPair.baseValue), Math.abs(numericPair.compareValue)),
    )
    const kind: SpecChangeKind = pair.status === 'matched'
      ? classifySpecChange({ valueChanged, limitsEquivalent, versionOrSourceChanged, unitExpressionChanged })
      : 'none'
    if (kind === 'none' && pair.status !== 'unmatched_spec') continue
    diffs.push({
      ruleId: cmp?.id ?? base!.id,
      ruleName: cmp?.name ?? base!.name,
      baselineVersion: ruleVersion(base),
      compareVersion: ruleVersion(cmp),
      baselineSourceRef: base?.sourceRef,
      compareSourceRef: cmp?.sourceRef,
      baselineUnit: base?.unit,
      compareUnit: cmp?.unit,
      baselineLimitsText: formatLimits(base),
      compareLimitsText: formatLimits(cmp),
      kind,
      limitsEquivalent,
      engineeringValueChanged: valueChanged,
    })
  }
  return diffs
}
