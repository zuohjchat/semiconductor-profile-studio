import type { ProfileDocument, ProfileNode, StructuralBinding } from '../document/types'
import type { SemanticCommand } from '../commands/types'
import {
  analyzeUpstreamImpact,
  getActiveVariant,
  getEffectiveSectionState,
  getSortedSteps,
  previewReimportSteps,
  type ImpactAnalysis,
  type ReimportDiffPreview,
  type ReimportStepInput,
} from './impact'
import type {
  ProcessStepInstance,
  ProcessVariant,
  StepCheckpointSnapshot,
  StepSectionState,
  StepSyncState,
} from './types'

export {
  analyzeUpstreamImpact,
  getActiveVariant,
  getEffectiveSectionState,
  getSortedSteps,
  previewReimportSteps,
  type ImpactAnalysis,
  type ReimportDiffPreview,
  type ReimportStepInput,
}

export interface StepDeltaSummary {
  addedIds: string[]
  removedIds: string[]
  modifiedIds: string[]
}

export interface ResolvedStepState {
  stepId: string
  stepCode: string
  stepName: string
  order: number
  mode: StepSectionState['mode']
  syncState: StepSyncState
  syncReason?: string
  /** Whether the incoming (before) snapshot at this step is trusted */
  beforeTrusted: boolean
  trusted: boolean
  isPending: boolean
  /** Shared reference for carry_forward/pending; new snapshot for delta/checkpoint */
  before: StepCheckpointSnapshot
  after: StepCheckpointSnapshot
  delta: StepDeltaSummary
  sourceStepId: string | null
  commandError?: string
}

export interface ResolvedFinalView {
  sectionId: string
  variantId: string
  snapshot: StepCheckpointSnapshot
  lastValidStepId: string | null
  lastValidStepCode?: string
  lastValidStepName?: string
  pendingCount: number
  needsReviewCount: number
  errorCount: number
  isComplete: boolean
  gapSummary?: string
}

export interface ResolvedTimeline {
  sectionId: string
  variantId: string
  steps: ResolvedStepState[]
  byStepId: Record<string, ResolvedStepState>
  finalView: ResolvedFinalView
  cycleStepIds: string[] | null
}

export type CommandBatchReplayFn = (
  baseDoc: ProfileDocument,
  artboardId: string,
  commands: SemanticCommand[],
) => { ok: true; doc: ProfileDocument } | { ok: false; reason: string }

const EMPTY_SNAPSHOT: StepCheckpointSnapshot = { nodeIds: [], nodes: {}, bindings: [] }

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v))
}

export function hasStepDependencyCycle(
  steps: ProcessStepInstance[],
  sectionId: string,
  variant?: ProcessVariant,
): string[] | null {
  const byId = new Map(steps.map((s) => [s.id, s]))
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const path: string[] = []

  const dfs = (id: string): string[] | null => {
    if (visiting.has(id)) {
      const idx = path.indexOf(id)
      return idx >= 0 ? [...path.slice(idx), id] : [id]
    }
    if (visited.has(id)) return null
    visiting.add(id)
    path.push(id)
    const step = byId.get(id)
    if (step) {
      const st = getEffectiveSectionState(step, sectionId, variant)
      for (const upId of st.upstreamStepIds ?? []) {
        if (byId.has(upId)) {
          const cyc = dfs(upId)
          if (cyc) return cyc
        }
      }
    }
    path.pop()
    visiting.delete(id)
    visited.add(id)
    return null
  }

  for (const s of steps) {
    const cyc = dfs(s.id)
    if (cyc) return cyc
  }
  return null
}

function diffSnapshots(before: StepCheckpointSnapshot, after: StepCheckpointSnapshot): StepDeltaSummary {
  if (before === after) return { addedIds: [], removedIds: [], modifiedIds: [] }
  const beforeSet = new Set(before.nodeIds)
  const afterSet = new Set(after.nodeIds)
  const addedIds: string[] = []
  const removedIds: string[] = []
  const modifiedIds: string[] = []

  for (const id of after.nodeIds) {
    if (!beforeSet.has(id)) {
      addedIds.push(id)
    } else if (JSON.stringify(before.nodes[id]) !== JSON.stringify(after.nodes[id])) {
      modifiedIds.push(id)
    }
  }
  for (const id of before.nodeIds) {
    if (!afterSet.has(id)) removedIds.push(id)
  }
  return { addedIds, removedIds, modifiedIds }
}

function buildMiniDocFromSnapshot(
  doc: ProfileDocument,
  artboardId: string,
  snap: StepCheckpointSnapshot,
): ProfileDocument {
  const refAb = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0]
  return {
    schemaVersion: doc.schemaVersion,
    id: doc.id,
    name: doc.name,
    updatedAt: doc.updatedAt,
    pubStyle: doc.pubStyle,
    activeArtboardId: refAb.id,
    artboards: [
      {
        id: refAb.id,
        name: refAb.name,
        width: refAb.width,
        height: refAb.height,
        scaleMode: refAb.scaleMode,
        calibration: refAb.calibration ? cloneJson(refAb.calibration) : undefined,
        styleOverrides: refAb.styleOverrides ? cloneJson(refAb.styleOverrides) : undefined,
        nodeIds: [...snap.nodeIds],
      },
    ],
    nodes: cloneJson(snap.nodes),
    bindings: cloneJson(snap.bindings),
    components: [],
    sharedSpecs: doc.sharedSpecs ? cloneJson(doc.sharedSpecs) : undefined,
    dimensionGroups: doc.dimensionGroups ? cloneJson(doc.dimensionGroups) : undefined,
    provenance: doc.provenance,
  }
}

export function extractSnapshotFromArtboard(doc: ProfileDocument, artboardId?: string): StepCheckpointSnapshot {
  const ab = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0]
  if (!ab) return EMPTY_SNAPSHOT
  const idSet = new Set(ab.nodeIds)
  const nodes: Record<string, ProfileNode> = {}
  for (const nid of ab.nodeIds) {
    if (doc.nodes[nid]) nodes[nid] = cloneJson(doc.nodes[nid])
  }
  const bindings: StructuralBinding[] = doc.bindings
    .filter((b) => idSet.has(b.sourceId) && idSet.has(b.targetId))
    .map((b) => cloneJson(b))
  return { nodeIds: [...ab.nodeIds], nodes, bindings }
}

/**
 * Resolve all steps in a process flow for a given cross-section & variant.
 * Memory-efficient: carry_forward and pending steps share immutable snapshot references (no 356x full copy!).
 */
export function resolveProcessTimeline(
  doc: ProfileDocument,
  replayFn: CommandBatchReplayFn,
  sectionId?: string,
  variantId?: string,
): ResolvedTimeline | null {
  const flow = doc.processFlow
  if (!flow) return null
  const secId = sectionId ?? flow.activeSectionId ?? flow.sections[0]?.id
  const variant = getActiveVariant(flow, variantId)
  const varId = variant?.id ?? flow.activeVariantId
  const secDef = flow.sections.find((s) => s.id === secId)
  const baseAbId = secDef?.baseArtboardId ?? doc.activeArtboardId ?? doc.artboards[0]?.id
  const sorted = getSortedSteps(flow)

  const cycle = hasStepDependencyCycle(sorted, secId, variant)
  const byStepId: Record<string, ResolvedStepState> = {}
  const resolvedList: ResolvedStepState[] = []

  let prevSnap: StepCheckpointSnapshot = EMPTY_SNAPSHOT
  let prevTrusted = true
  let prevSourceStepId: string | null = null
  let lastValidSnap: StepCheckpointSnapshot = EMPTY_SNAPSHOT
  let lastValidStep: ProcessStepInstance | null = null
  let pendingCount = 0
  let needsReviewCount = 0
  let errorCount = 0

  for (const step of sorted) {
    const st = getEffectiveSectionState(step, secId, variant)
    // Determine upstream input snapshot (explicit upstreamStepIds or sequential prev)
    let inputSnap: StepCheckpointSnapshot = prevSnap
    let inputTrusted: boolean = prevTrusted
    let inputSourceId: string | null = prevSourceStepId

    if (st.upstreamStepIds && st.upstreamStepIds.length > 0) {
      const primaryUp = byStepId[st.upstreamStepIds[0]]
      if (primaryUp) {
        inputSnap = primaryUp.after
        inputTrusted = st.upstreamStepIds.every((uid) => Boolean(byStepId[uid]?.trusted))
        inputSourceId = primaryUp.sourceStepId
      } else {
        inputSnap = EMPTY_SNAPSHOT
        inputTrusted = false
        inputSourceId = null
      }
    }

    if (cycle && cycle.includes(step.id)) {
      errorCount++
      const r: ResolvedStepState = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: st.mode,
        syncState: 'error',
        syncReason: `偵測到循環依賴：${cycle.join(' → ')}`,
        beforeTrusted: false,
        trusted: false,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
        commandError: 'CYCLE_DEPENDENCY',
      }
      byStepId[step.id] = r
      resolvedList.push(r)
      continue
    }

    if (st.mode === 'pending') {
      pendingCount++
      const r: ResolvedStepState = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: 'pending',
        syncState: 'pending',
        syncReason: st.syncReason ?? '尚無繪圖資料（待補）',
        beforeTrusted: inputTrusted,
        trusted: false,
        isPending: true,
        before: inputSnap,
        after: inputSnap, // Shared reference, never copied; marked untrusted
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
      }
      byStepId[step.id] = r
      resolvedList.push(r)
      // Pending step creates an unverified gap for downstream unless an explicit checkpoint follows
      prevSnap = inputSnap
      prevTrusted = false
      prevSourceStepId = inputSourceId
      continue
    }

    if (st.mode === 'carry_forward') {
      const syncState: StepSyncState = inputTrusted ? 'synced' : 'needs_review'
      if (!inputTrusted) needsReviewCount++
      const r: ResolvedStepState = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: 'carry_forward',
        syncState,
        syncReason: inputTrusted ? '明確沿用前站結果' : '上游含待補或待核對站點，沿用結果待核對',
        beforeTrusted: inputTrusted,
        trusted: inputTrusted,
        isPending: false,
        before: inputSnap,
        after: inputSnap, // O(1) shared reference!
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
      }
      byStepId[step.id] = r
      resolvedList.push(r)
      if (inputTrusted) {
        lastValidSnap = inputSnap
        lastValidStep = step
      }
      prevSnap = inputSnap
      prevTrusted = inputTrusted
      prevSourceStepId = inputSourceId
      continue
    }

    if (st.mode === 'checkpoint' || st.mode === 'manual_override') {
      const snap = st.checkpoint ?? EMPTY_SNAPSHOT
      const isReview = st.syncState === 'needs_review' || (st.mode === 'manual_override' && !st.manualConfirmed && !inputTrusted)
      if (isReview) needsReviewCount++
      const trusted = st.mode === 'checkpoint' ? !isReview : !isReview
      const r: ResolvedStepState = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: st.mode,
        syncState: isReview ? 'needs_review' : 'synced',
        syncReason: isReview
          ? (st.syncReason ?? '上游已變更，人工站保留既有成果並標示待核對')
          : (st.mode === 'checkpoint' ? '獨立檢查點基準' : '人工站已確認'),
        beforeTrusted: inputTrusted,
        trusted,
        isPending: false,
        before: inputSnap,
        after: snap,
        delta: diffSnapshots(inputSnap, snap),
        sourceStepId: step.id,
      }
      byStepId[step.id] = r
      resolvedList.push(r)
      lastValidSnap = snap
      lastValidStep = step
      prevSnap = snap
      prevTrusted = trusted
      prevSourceStepId = step.id
      continue
    }

    // mode === 'delta_commands'
    const cmds = st.commands ?? []
    if (!cmds.length) {
      const syncState: StepSyncState = inputTrusted ? 'synced' : 'needs_review'
      if (!inputTrusted) needsReviewCount++
      const r: ResolvedStepState = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: 'delta_commands',
        syncState,
        syncReason: '無變更命令',
        beforeTrusted: inputTrusted,
        trusted: inputTrusted,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
      }
      byStepId[step.id] = r
      resolvedList.push(r)
      prevSnap = inputSnap
      prevTrusted = inputTrusted
      prevSourceStepId = inputSourceId
      continue
    }

    const mini = buildMiniDocFromSnapshot(doc, baseAbId, inputSnap)
    const replayed = replayFn(mini, baseAbId, cmds)
    if (!replayed.ok) {
      errorCount++
      const r: ResolvedStepState = {
        stepId: step.id,
        stepCode: step.stepCode,
        stepName: step.name,
        order: step.order,
        mode: 'delta_commands',
        syncState: 'error',
        syncReason: replayed.reason,
        beforeTrusted: inputTrusted,
        trusted: false,
        isPending: false,
        before: inputSnap,
        after: inputSnap,
        delta: { addedIds: [], removedIds: [], modifiedIds: [] },
        sourceStepId: inputSourceId,
        commandError: replayed.reason,
      }
      byStepId[step.id] = r
      resolvedList.push(r)
      prevSnap = inputSnap
      prevTrusted = false
      prevSourceStepId = inputSourceId
      continue
    }

    const afterSnap = extractSnapshotFromArtboard(replayed.doc, baseAbId)
    const syncState: StepSyncState = inputTrusted ? 'synced' : 'needs_review'
    if (!inputTrusted) needsReviewCount++
    const r: ResolvedStepState = {
      stepId: step.id,
      stepCode: step.stepCode,
      stepName: step.name,
      order: step.order,
      mode: 'delta_commands',
      syncState,
      syncReason: inputTrusted ? undefined : '上游存在未確認站點，此站重算結果待核對',
      beforeTrusted: inputTrusted,
      trusted: inputTrusted,
      isPending: false,
      before: inputSnap,
      after: afterSnap,
      delta: diffSnapshots(inputSnap, afterSnap),
      sourceStepId: step.id,
    }
    byStepId[step.id] = r
    resolvedList.push(r)
    lastValidSnap = afterSnap
    lastValidStep = step
    prevSnap = afterSnap
    prevTrusted = inputTrusted
    prevSourceStepId = step.id
  }

  const isComplete = resolvedList.length > 0 && pendingCount === 0 && needsReviewCount === 0 && errorCount === 0 && !cycle
  const gaps: string[] = []
  if (pendingCount > 0) gaps.push(`${pendingCount} 站待補`)
  if (needsReviewCount > 0) gaps.push(`${needsReviewCount} 站待核對`)
  if (errorCount > 0) gaps.push(`${errorCount} 站異常`)

  return {
    sectionId: secId,
    variantId: varId,
    steps: resolvedList,
    byStepId,
    finalView: {
      sectionId: secId,
      variantId: varId,
      snapshot: lastValidSnap,
      lastValidStepId: lastValidStep?.id ?? null,
      lastValidStepCode: lastValidStep?.stepCode,
      lastValidStepName: lastValidStep?.name,
      pendingCount,
      needsReviewCount,
      errorCount,
      isComplete,
      gapSummary: gaps.length ? `尚有缺口（${gaps.join(' · ')}），目前顯示最近可信結果` : undefined,
    },
    cycleStepIds: cycle,
  }
}
