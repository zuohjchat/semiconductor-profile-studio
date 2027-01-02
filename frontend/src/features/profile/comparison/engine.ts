import { deepClone } from '../commands/operations'
import type { SemanticCommand } from '../commands/types'
import type { ProfileDocument } from '../document/types'
import {
  analyzeUpstreamImpact,
  extractSnapshotFromArtboard,
  getActiveVariant,
  getEffectiveSectionState,
  getSortedSteps,
  type ResolvedStepState,
  type ResolvedTimeline,
} from '../process/engine'
import { resolveFlowWithBus } from '../process/replayAdapter'
import type { ProcessStepInstance, StepCheckpointSnapshot } from '../process/types'
import { computeEngineeringDiffsFromSnapshots, diffSnapshots } from './engineeringDiff'
import { computeNgDiffAndTrace } from './ngTrace'
import type {
  CompareSourceRef,
  ComparisonReport,
  FinalProductDiff,
  StepAdoptionPlan,
  StepDiffEntry,
} from './types'

function emptySnapshot(): StepCheckpointSnapshot {
  return { nodeIds: [], nodes: {}, bindings: [] }
}

function summarizeNodeDiffs(diffs: ReturnType<typeof diffSnapshots>) {
  return {
    added: diffs.filter((d) => d.status === 'added').length,
    removed: diffs.filter((d) => d.status === 'removed').length,
    modified: diffs.filter((d) => d.status === 'geometry_changed' || d.status === 'material_changed' || d.status === 'engineering_changed').length,
    styleOnly: diffs.filter((d) => d.status === 'style_only').length,
  }
}

function buildFinalDiff(
  baselineSnap: StepCheckpointSnapshot,
  compareSnap: StepCheckpointSnapshot,
): FinalProductDiff {
  const nodeDiffs = diffSnapshots(baselineSnap, compareSnap)
  const structuralChangeCount = nodeDiffs.filter((d) => d.isStructuralChange).length
  const styleOnlyChangeCount = nodeDiffs.filter((d) => d.status === 'style_only').length
  const hasEngineeringChanges = structuralChangeCount > 0

  let summaryText = '工程參數與結構無變更'
  if (structuralChangeCount > 0) {
    const s = summarizeNodeDiffs(nodeDiffs)
    const parts: string[] = []
    if (s.added) parts.push(`新增 ${s.added}`)
    if (s.removed) parts.push(`移除 ${s.removed}`)
    if (s.modified) parts.push(`幾何/工程變更 ${s.modified}`)
    if (s.styleOnly) parts.push(`僅顯示調整 ${s.styleOnly}`)
    summaryText = parts.join(' · ')
  } else if (styleOnlyChangeCount > 0) {
    summaryText = `工程參數無變更（僅 ${styleOnlyChangeCount} 項顯示/標註位置調整）`
  }

  return {
    baselineSnapshot: baselineSnap,
    compareSnapshot: compareSnap,
    nodeDiffs,
    structuralChangeCount,
    styleOnlyChangeCount,
    hasEngineeringChanges,
    summaryText,
  }
}

function buildStepDiffEntries(
  baseSteps: ProcessStepInstance[],
  cmpSteps: ProcessStepInstance[],
  baseTl: ResolvedTimeline | null,
  cmpTl: ResolvedTimeline | null,
  sectionMatched: boolean,
): StepDiffEntry[] {
  const entries: StepDiffEntry[] = []
  const baseById = new Map(baseSteps.map((s) => [s.id, s]))
  const baseByCodeName = new Map<string, ProcessStepInstance[]>()
  for (const s of baseSteps) {
    const k = `${s.stepCode}::${s.name}`
    const arr = baseByCodeName.get(k) ?? []
    arr.push(s)
    baseByCodeName.set(k, arr)
  }
  const usedBase = new Set<string>()

  const pairForCompare = (cs: ProcessStepInstance): ProcessStepInstance | undefined => {
    if (baseById.has(cs.id) && !usedBase.has(cs.id)) return baseById.get(cs.id)
    if (cs.sourceKey) {
      const m = baseSteps.filter((b) => !usedBase.has(b.id) && b.sourceKey === cs.sourceKey)
      if (m.length === 1) return m[0]
    }
    const ck = `${cs.stepCode}::${cs.name}`
    const cands = (baseByCodeName.get(ck) ?? []).filter((b) => !usedBase.has(b.id))
    const cmpSame = cmpSteps.filter((x) => `${x.stepCode}::${x.name}` === ck)
    if (cands.length === 1 && cmpSame.length === 1) return cands[0]
    return undefined
  }

  for (const cs of cmpSteps) {
    const bs = pairForCompare(cs)
    const cState: ResolvedStepState | undefined = cmpTl?.byStepId[cs.id]
    if (!bs) {
      const nodeDiffs = cState ? diffSnapshots(emptySnapshot(), cState.after) : []
      entries.push({
        stepKey: `cmp:${cs.id}`,
        compareStepId: cs.id,
        stepCode: cs.stepCode,
        stepName: cs.name,
        status: 'added',
        compareOrder: cs.order,
        sectionStatus: sectionMatched ? 'matched' : 'missing_baseline_section',
        hasConfigChange: true,
        hasGeometryChange: nodeDiffs.some((d) => d.isStructuralChange),
        hasMaterialChange: false,
        hasSpecChange: false,
        hasStyleOnlyChange: false,
        isManualOverride: cState?.mode === 'manual_override',
        isIndependentBranch: Boolean(cs.sections[cmpTl?.sectionId ?? '']?.independentBranch),
        isPending: Boolean(cState?.isPending),
        changeTags: ['新增站點'],
        summary: `比較方案新增站點 #${cs.order}`,
        nodeDiffs,
        nodeDiffSummary: summarizeNodeDiffs(nodeDiffs),
        compareSnapshot: cState?.after,
      })
      continue
    }

    usedBase.add(bs.id)
    const bState: ResolvedStepState | undefined = baseTl?.byStepId[bs.id]
    const nodeDiffs = bState && cState ? diffSnapshots(bState.after, cState.after) : []
    const ndSum = summarizeNodeDiffs(nodeDiffs)
    const hasConfigChange =
      bs.stepCode !== cs.stepCode ||
      bs.name !== cs.name ||
      JSON.stringify(bs.rawParams ?? null) !== JSON.stringify(cs.rawParams ?? null) ||
      (bs.rawUnit ?? '') !== (cs.rawUnit ?? '') ||
      bState?.mode !== cState?.mode
    const hasGeometryChange = nodeDiffs.some((d) => d.status === 'added' || d.status === 'removed' || d.status === 'geometry_changed')
    const hasMaterialChange = nodeDiffs.some((d) => d.status === 'material_changed')
    const hasSpecChange = nodeDiffs.some((d) => d.status === 'engineering_changed')
    const hasStyleOnlyChange = !hasGeometryChange && !hasMaterialChange && !hasSpecChange && ndSum.styleOnly > 0
    const moved = bs.order !== cs.order

    const changeTags: string[] = []
    if (moved) changeTags.push(`順序 #${bs.order}→#${cs.order}`)
    if (hasConfigChange) changeTags.push('站點設定變更')
    if (hasGeometryChange) changeTags.push('幾何變更')
    if (hasMaterialChange) changeTags.push('材料變更')
    if (hasSpecChange) changeTags.push('規格/設計值變更')
    if (hasStyleOnlyChange) changeTags.push('僅顯示調整')
    const isIndepBranch = Boolean(
      cs.sections[cmpTl?.sectionId ?? '']?.independentBranch || bs.sections[baseTl?.sectionId ?? '']?.independentBranch,
    )
    if (cState?.mode === 'manual_override') changeTags.push('人工覆寫')
    if (isIndepBranch) changeTags.push('獨立分支')
    if (cState?.isPending) changeTags.push('待補')

    const status = hasConfigChange || hasGeometryChange || hasMaterialChange || hasSpecChange || hasStyleOnlyChange
      ? 'modified'
      : moved
        ? 'moved'
        : 'unchanged'

    entries.push({
      stepKey: bs.id,
      baselineStepId: bs.id,
      compareStepId: cs.id,
      stepCode: cs.stepCode,
      stepName: cs.name,
      status,
      baselineOrder: bs.order,
      compareOrder: cs.order,
      sectionStatus: sectionMatched ? 'matched' : 'missing_compare_section',
      hasConfigChange,
      hasGeometryChange,
      hasMaterialChange,
      hasSpecChange,
      hasStyleOnlyChange,
      isManualOverride: cState?.mode === 'manual_override' || bState?.mode === 'manual_override',
      isIndependentBranch: isIndepBranch,
      isPending: Boolean(cState?.isPending),
      changeTags,
      summary: changeTags.length ? changeTags.join(' · ') : '無變更',
      nodeDiffs,
      nodeDiffSummary: ndSum,
      baselineSnapshot: bState?.after,
      compareSnapshot: cState?.after,
    })
  }

  for (const bs of baseSteps) {
    if (usedBase.has(bs.id)) continue
    const bState = baseTl?.byStepId[bs.id]
    const nodeDiffs = bState ? diffSnapshots(bState.after, emptySnapshot()) : []
    entries.push({
      stepKey: `base:${bs.id}`,
      baselineStepId: bs.id,
      stepCode: bs.stepCode,
      stepName: bs.name,
      status: 'removed',
      baselineOrder: bs.order,
      sectionStatus: sectionMatched ? 'matched' : 'missing_compare_section',
      hasConfigChange: true,
      hasGeometryChange: nodeDiffs.some((d) => d.isStructuralChange),
      hasMaterialChange: false,
      hasSpecChange: false,
      hasStyleOnlyChange: false,
      isManualOverride: bState?.mode === 'manual_override',
      isIndependentBranch: Boolean(bs.sections[baseTl?.sectionId ?? '']?.independentBranch),
      isPending: Boolean(bState?.isPending),
      changeTags: ['基準獨有 / 已移除'],
      summary: `比較方案缺少此站點（原 #${bs.order}）`,
      nodeDiffs,
      nodeDiffSummary: summarizeNodeDiffs(nodeDiffs),
      baselineSnapshot: bState?.after,
    })
  }

  return entries
}

/** Compare two variants inside the same ProcessFlow document (e.g. Baseline vs Exp A). */
export function compareVariantsInDocument(
  doc: ProfileDocument,
  baselineVariantId: string,
  compareVariantId: string,
  sectionId?: string,
): ComparisonReport {
  const t0 = Date.now()
  const flow = doc.processFlow
  if (!flow) {
    return compareDocuments(doc, doc)
  }
  const secId = sectionId ?? flow.activeSectionId ?? flow.sections[0]?.id
  const secDef = flow.sections.find((s) => s.id === secId)
  const baseVar = flow.variants.find((v) => v.id === baselineVariantId) ?? flow.variants[0]
  const cmpVar = flow.variants.find((v) => v.id === compareVariantId) ?? flow.variants[flow.variants.length - 1]
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0]

  const baseTl = resolveFlowWithBus(doc, secId, baseVar?.id)
  const cmpTl = resolveFlowWithBus(doc, secId, cmpVar?.id)
  const sorted = getSortedSteps(flow)

  const stepDiffs = buildStepDiffEntries(sorted, sorted, baseTl, cmpTl, Boolean(secDef))
  const baseFinal = baseTl?.finalView.snapshot ?? emptySnapshot()
  const cmpFinal = cmpTl?.finalView.snapshot ?? emptySnapshot()
  const finalDiff = buildFinalDiff(baseFinal, cmpFinal)

  const engineeringDiffs = computeEngineeringDiffsFromSnapshots(baseFinal, cmpFinal, {
    stepId: 'final',
    stepCode: 'Final',
    sectionId: secId,
    sectionMatched: Boolean(secDef),
    baselineAb: ab,
    compareAb: ab,
  })
  const ng = computeNgDiffAndTrace(doc, doc, baseTl, cmpTl)

  const baselineRef: CompareSourceRef = {
    kind: 'variant',
    label: baseVar?.name ?? 'Baseline',
    docId: doc.id,
    variantId: baseVar?.id,
    variantName: baseVar?.name,
    sectionId: secId,
    sectionName: secDef?.name,
    phase: 'final',
  }
  const compareRef: CompareSourceRef = {
    kind: 'variant',
    label: cmpVar?.name ?? 'Compare',
    docId: doc.id,
    variantId: cmpVar?.id,
    variantName: cmpVar?.name,
    sectionId: secId,
    sectionName: secDef?.name,
    phase: 'final',
  }

  const changedStepsCount = stepDiffs.filter((s) => s.status !== 'unchanged').length
  const summaryText = `${baselineRef.label} vs ${compareRef.label}（${secDef?.name ?? '預設切面'}）· 異動站 ${changedStepsCount} · ${finalDiff.summaryText} · ${ng.summary.banner}`

  return {
    baseline: baselineRef,
    compare: compareRef,
    sectionId: secId,
    sectionName: secDef?.name,
    sectionMatched: Boolean(secDef),
    stepDiffs,
    finalDiff,
    engineeringDiffs,
    ngDiffs: ng.entries,
    ngSummary: ng.summary,
    summaryText,
    computedAtMs: Date.now() - t0,
  }
}

/** Compare Before vs After of a single step in a ProcessFlow document. */
export function compareStepBeforeAfter(
  doc: ProfileDocument,
  stepId: string,
  sectionId?: string,
  variantId?: string,
): ComparisonReport {
  const t0 = Date.now()
  const flow = doc.processFlow
  const secId = sectionId ?? flow?.activeSectionId ?? flow?.sections[0]?.id
  const secDef = flow?.sections.find((s) => s.id === secId)
  const activeVar = flow ? getActiveVariant(flow, variantId) : undefined
  const tl = resolveFlowWithBus(doc, secId, activeVar?.id)
  const st = tl?.byStepId[stepId]
  const ab = doc.artboards.find((a) => a.id === secDef?.baseArtboardId) ?? doc.artboards[0]

  const beforeSnap = st?.before ?? emptySnapshot()
  const afterSnap = st?.after ?? emptySnapshot()
  const finalDiff = buildFinalDiff(beforeSnap, afterSnap)
  const engineeringDiffs = computeEngineeringDiffsFromSnapshots(beforeSnap, afterSnap, {
    stepId,
    stepCode: st?.stepCode,
    sectionId: secId,
    sectionMatched: Boolean(st),
    baselineAb: ab,
    compareAb: ab,
  })
  const ng = computeNgDiffAndTrace(doc, doc, tl, tl)

  const stepLabel = st ? `${st.stepCode} ${st.stepName}` : stepId
  return {
    baseline: { kind: 'step_phase', label: `${stepLabel}（進站）`, docId: doc.id, stepId, stepCode: st?.stepCode, sectionId: secId, sectionName: secDef?.name, phase: 'before' },
    compare: { kind: 'step_phase', label: `${stepLabel}（出站）`, docId: doc.id, stepId, stepCode: st?.stepCode, sectionId: secId, sectionName: secDef?.name, phase: 'after' },
    sectionId: secId,
    sectionName: secDef?.name,
    sectionMatched: Boolean(st),
    sectionWarning: st ? undefined : `找不到站點 ${stepId}`,
    stepDiffs: [],
    finalDiff,
    engineeringDiffs,
    ngDiffs: ng.entries,
    ngSummary: ng.summary,
    summaryText: `${stepLabel} 進站 vs 出站 · ${finalDiff.summaryText}`,
    computedAtMs: Date.now() - t0,
  }
}

/** Compare two documents (e.g. Revision v1 vs v2, or Target Design vs External Inference Result). */
export function compareDocuments(
  baselineDoc: ProfileDocument,
  compareDoc: ProfileDocument,
  opts?: { baselineLabel?: string; compareLabel?: string; sectionId?: string; baselineVariantId?: string; compareVariantId?: string },
): ComparisonReport {
  const t0 = Date.now()
  const bFlow = baselineDoc.processFlow
  const cFlow = compareDoc.processFlow

  const bSecId = opts?.sectionId ?? bFlow?.activeSectionId ?? bFlow?.sections[0]?.id
  const cSecId = opts?.sectionId ?? cFlow?.activeSectionId ?? cFlow?.sections[0]?.id
  const bSecDef = bFlow?.sections.find((s) => s.id === bSecId)
  const cSecDef = cFlow?.sections.find((s) => s.id === cSecId) ?? (bSecDef ? cFlow?.sections.find((s) => s.name === bSecDef.name) : undefined)
  const sectionMatched = bFlow && cFlow ? Boolean(bSecDef && cSecDef) : true
  const sectionWarning = !sectionMatched ? `切面不對應（基準「${bSecDef?.name ?? bSecId ?? '無'}」vs 比較「${cSecDef?.name ?? cSecId ?? '無'}」），禁止臆配定量差額` : undefined

  const baseTl = bFlow ? resolveFlowWithBus(baselineDoc, bSecDef?.id, opts?.baselineVariantId) : null
  const cmpTl = cFlow ? resolveFlowWithBus(compareDoc, cSecDef?.id, opts?.compareVariantId) : null

  const baseAb = baselineDoc.artboards.find((a) => a.id === (bSecDef?.baseArtboardId ?? baselineDoc.activeArtboardId)) ?? baselineDoc.artboards[0]
  const cmpAb = compareDoc.artboards.find((a) => a.id === (cSecDef?.baseArtboardId ?? compareDoc.activeArtboardId)) ?? compareDoc.artboards[0]

  const baseFinal = baseTl ? baseTl.finalView.snapshot : extractSnapshotFromArtboard(baselineDoc, baseAb?.id ?? '')
  const cmpFinal = cmpTl ? cmpTl.finalView.snapshot : extractSnapshotFromArtboard(compareDoc, cmpAb?.id ?? '')

  const stepDiffs = bFlow && cFlow
    ? buildStepDiffEntries(getSortedSteps(bFlow), getSortedSteps(cFlow), baseTl, cmpTl, sectionMatched)
    : []
  const finalDiff = buildFinalDiff(baseFinal, cmpFinal)
  const engineeringDiffs = computeEngineeringDiffsFromSnapshots(baseFinal, cmpFinal, {
    stepId: 'final',
    stepCode: 'Final',
    sectionId: cSecDef?.id ?? bSecDef?.id,
    sectionMatched,
    baselineAb: baseAb,
    compareAb: cmpAb,
  })
  const ng = computeNgDiffAndTrace(baselineDoc, compareDoc, baseTl, cmpTl)

  const baselineRef: CompareSourceRef = {
    kind: 'document',
    label: opts?.baselineLabel ?? baselineDoc.name,
    docId: baselineDoc.id,
    sectionId: bSecDef?.id,
    sectionName: bSecDef?.name,
    phase: 'final',
  }
  const compareRef: CompareSourceRef = {
    kind: 'document',
    label: opts?.compareLabel ?? compareDoc.name,
    docId: compareDoc.id,
    sectionId: cSecDef?.id,
    sectionName: cSecDef?.name,
    phase: 'final',
  }

  return {
    baseline: baselineRef,
    compare: compareRef,
    sectionId: cSecDef?.id ?? bSecDef?.id,
    sectionName: cSecDef?.name ?? bSecDef?.name,
    sectionMatched,
    sectionWarning,
    stepDiffs,
    finalDiff,
    engineeringDiffs,
    ngDiffs: ng.entries,
    ngSummary: ng.summary,
    summaryText: `${baselineRef.label} vs ${compareRef.label} · ${finalDiff.summaryText} · ${ng.summary.banner}`,
    computedAtMs: Date.now() - t0,
  }
}

/**
 * Build a safe step-by-step adoption plan from `sourceVariantId` into `targetVariantId`.
 * Protects baseline (never silently overwrites baseline unless explicitly chosen), manual_override steps,
 * locked nodes, and validates upstream dependencies so partial adoption never breaks required deps!
 */
export function buildStepAdoptionPlan(
  doc: ProfileDocument,
  sourceVariantId: string,
  targetVariantId: string,
  selectedStepIds: string[],
  sectionId?: string,
  opts?: { allowOverwriteManual?: boolean },
): StepAdoptionPlan {
  const flow = doc.processFlow
  const baseDocUpdatedAt = doc.updatedAt
  if (!flow) {
    return {
      ok: false, blockedReason: '文件尚未建立製程 Flow', sourceVariantId, targetVariantId, sectionId: '',
      selectedStepIds, requiredDependencyIds: [], protectedSteps: [], downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
    }
  }
  const secId = sectionId ?? flow.activeSectionId
  const srcVar = flow.variants.find((v) => v.id === sourceVariantId)
  const tgtVar = flow.variants.find((v) => v.id === targetVariantId)
  if (!srcVar || !tgtVar) {
    return {
      ok: false, blockedReason: '找不到來源或目標實驗方案', sourceVariantId, targetVariantId, sectionId: secId,
      selectedStepIds, requiredDependencyIds: [], protectedSteps: [], downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
    }
  }
  if (srcVar.id === tgtVar.id) {
    return {
      ok: false, blockedReason: '來源與目標為同一方案，無需採用', sourceVariantId, targetVariantId, sectionId: secId,
      selectedStepIds, requiredDependencyIds: [], protectedSteps: [], downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
    }
  }
  if (selectedStepIds.length === 0) {
    return {
      ok: false, blockedReason: '請至少選取一個要採用的製程站點', sourceVariantId, targetVariantId, sectionId: secId,
      selectedStepIds, requiredDependencyIds: [], protectedSteps: [], downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
    }
  }

  const selectedSet = new Set(selectedStepIds)
  const requiredDependencyIds: string[] = []
  const protectedSteps: StepAdoptionPlan['protectedSteps'] = []
  const commands: SemanticCommand[] = []
  const impactParts: string[] = []

  // Check dependency closure: if a selected step's delta_commands references a node created ONLY in an unselected upstream step of srcVar, block or report required dependency!
  const sorted = getSortedSteps(flow)
  const stepById = new Map(sorted.map((s) => [s.id, s]))

  for (const stepId of selectedStepIds) {
    const step = stepById.get(stepId)
    if (!step) {
      return {
        ok: false, blockedReason: `找不到站點 ${stepId}（候選已過期，請重新驗證）`, sourceVariantId, targetVariantId, sectionId: secId,
        selectedStepIds, requiredDependencyIds, protectedSteps, downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
      }
    }
    const srcState = getEffectiveSectionState(step, secId, srcVar)
    const tgtState = getEffectiveSectionState(step, secId, tgtVar)

    // Check explicit upstreamStepIds dependency
    for (const depId of srcState.upstreamStepIds ?? []) {
      const depStep = stepById.get(depId)
      if (!depStep) continue
      const srcDep = getEffectiveSectionState(depStep, secId, srcVar)
      const tgtDep = getEffectiveSectionState(depStep, secId, tgtVar)
      if (JSON.stringify(srcDep) !== JSON.stringify(tgtDep) && !selectedSet.has(depId)) {
        requiredDependencyIds.push(depId)
      }
    }

    // Protect manual_override in target unless explicitly allowed
    if (tgtState.mode === 'manual_override' && !opts?.allowOverwriteManual) {
      protectedSteps.push({ stepId, stepCode: step.stepCode, reason: '目標站點為人工覆寫成果，已受保護不覆寫' })
      continue
    }

    // Protect locked nodes in target checkpoint
    if (tgtState.checkpoint && Object.values(tgtState.checkpoint.nodes).some((n) => n.locked)) {
      protectedSteps.push({ stepId, stepCode: step.stepCode, reason: '目標站點含已鎖定物件，已受保護' })
      continue
    }

    if (srcState.mode === 'delta_commands' && srcState.commands) {
      commands.push({
        type: 'flow.step_set_commands',
        stepId,
        sectionId: secId,
        variantId: tgtVar.id,
        commands: deepClone(srcState.commands),
      })
    } else {
      commands.push({
        type: 'flow.step_set_mode',
        stepIds: [stepId],
        sectionId: secId,
        variantId: tgtVar.id,
        mode: srcState.mode,
        checkpoint: srcState.checkpoint ? deepClone(srcState.checkpoint) : undefined,
        commands: srcState.commands ? deepClone(srcState.commands) : undefined,
        upstreamStepIds: srcState.upstreamStepIds ? [...srcState.upstreamStepIds] : undefined,
        independentBranch: srcState.independentBranch,
        reason: `由「${srcVar.name}」逐站採用`,
      })
    }

    const imp = analyzeUpstreamImpact(doc, stepId, secId, tgtVar.id)
    if (imp) impactParts.push(`${step.stepCode}: ${imp.summaryText}`)
  }

  if (requiredDependencyIds.length > 0) {
    const depCodes = requiredDependencyIds.map((id) => stepById.get(id)?.stepCode ?? id).join(', ')
    return {
      ok: false,
      blockedReason: `部分採用缺少必要上游依賴站點（${depCodes}），請一併勾選或改為整批採用`,
      sourceVariantId, targetVariantId, sectionId: secId, selectedStepIds,
      requiredDependencyIds: [...new Set(requiredDependencyIds)],
      protectedSteps, downstreamImpactSummary: impactParts.join('；'), commands: [], baseDocUpdatedAt,
    }
  }

  if (commands.length === 0) {
    return {
      ok: false,
      blockedReason: protectedSteps.length ? '所選站點皆受人工或鎖定保護，無可套用項目' : '無可採用之變更',
      sourceVariantId, targetVariantId, sectionId: secId, selectedStepIds,
      requiredDependencyIds: [], protectedSteps, downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
    }
  }

  return {
    ok: true,
    sourceVariantId,
    targetVariantId,
    sectionId: secId,
    selectedStepIds,
    requiredDependencyIds: [],
    protectedSteps,
    downstreamImpactSummary: impactParts.length ? impactParts.join('；') : '無額外下游影響',
    commands,
    baseDocUpdatedAt,
  }
}
