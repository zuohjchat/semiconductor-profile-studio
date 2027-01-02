import type { ProfileDocument } from '../document/types'
import type { SemanticCommand } from '../commands/types'
import { deepClone } from '../commands/operations'
import {
  extractSnapshotFromArtboard,
  getActiveVariant,
  getEffectiveSectionState,
  resolveProcessTimeline,
  type CommandBatchReplayFn,
} from './engine'
import { markDownstreamNeedsReview, writeSectionState } from './flowHandlers'
import type { StepCheckpointSnapshot } from './types'

export function isCanvasStepEditCommand(cmd: SemanticCommand): boolean {
  return (
    cmd.type.startsWith('node.') ||
    cmd.type === 'trench.remove_film_region' ||
    cmd.type.startsWith('spec.') ||
    cmd.type === 'dim.assign_group' ||
    cmd.type === 'dim.auto_generate' ||
    cmd.type === 'module.insert' ||
    cmd.type === 'module.set_override' ||
    cmd.type === 'module.clear_override' ||
    cmd.type === 'module.upgrade_instance' ||
    cmd.type === 'component.insert' ||
    cmd.type === 'doc.auto_tidy'
  )
}

export function isMultiIdGeneratorCommand(cmd: SemanticCommand): boolean {
  return (
    cmd.type === 'node.duplicate' ||
    cmd.type === 'node.array_horizontal' ||
    cmd.type === 'node.mirror_horizontal' ||
    cmd.type === 'node.boolean' ||
    cmd.type === 'dim.auto_generate' ||
    cmd.type === 'component.insert' ||
    cmd.type === 'module.insert'
  )
}

export function coalesceStepCommands(
  existing: SemanticCommand[],
  incoming: SemanticCommand[],
): SemanticCommand[] {
  const out = deepClone(existing)
  for (const cmd of incoming) {
    const last = out[out.length - 1]
    if (last && last.type === 'node.update' && cmd.type === 'node.update' && last.id === cmd.id) {
      last.patch = { ...last.patch, ...deepClone(cmd.patch) }
      continue
    }
    if (
      last &&
      last.type === 'spec.set' &&
      cmd.type === 'spec.set' &&
      last.nodeId === cmd.nodeId &&
      last.paramKey === cmd.paramKey &&
      last.spec !== null &&
      cmd.spec !== null
    ) {
      last.spec = { ...last.spec, ...deepClone(cmd.spec) }
      continue
    }
    out.push(deepClone(cmd))
  }
  return out
}

/**
 * Project a step snapshot onto a target artboard cleanly:
 * removes old nodes exclusive to that artboard (preventing orphan nodes),
 * writes the snapshot's nodes, updates artboard.nodeIds, and syncs bindings
 * without disturbing any other artboards in the document.
 */
export function projectSnapshotOntoArtboard(
  doc: ProfileDocument,
  artboardId: string,
  snap: StepCheckpointSnapshot,
): void {
  const ab = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0]
  if (!ab) return
  const otherArtboardNodeIds = new Set<string>()
  for (const other of doc.artboards) {
    if (other.id === ab.id) continue
    for (const nid of other.nodeIds) otherArtboardNodeIds.add(nid)
  }
  const oldAbNodeIds = new Set(ab.nodeIds)
  for (const oldId of oldAbNodeIds) {
    if (!otherArtboardNodeIds.has(oldId)) {
      delete doc.nodes[oldId]
    }
  }
  for (const [nid, n] of Object.entries(snap.nodes)) {
    doc.nodes[nid] = deepClone(n)
  }
  ab.nodeIds = [...snap.nodeIds]
  const keptBindings = doc.bindings.filter(
    (b) => !oldAbNodeIds.has(b.sourceId) && !oldAbNodeIds.has(b.targetId),
  )
  doc.bindings = [...keptBindings, ...deepClone(snap.bindings)]
}

export function projectFlowActiveStepOnDoc(
  doc: ProfileDocument,
  replayFn: CommandBatchReplayFn,
): void {
  const flow = doc.processFlow
  if (!flow) return
  const tl = resolveProcessTimeline(doc, replayFn, flow.activeSectionId, flow.activeVariantId)
  if (!tl) return
  const secDef = flow.sections.find((s) => s.id === flow.activeSectionId)
  const abId = secDef?.baseArtboardId ?? doc.activeArtboardId ?? doc.artboards[0]?.id
  if (!abId) return
  let snap = tl.finalView.snapshot
  if (flow.activeStepId !== 'final') {
    const st = tl.byStepId[flow.activeStepId]
    if (st) {
      snap = flow.viewPhase === 'before' ? st.before : st.after
    }
  }
  projectSnapshotOntoArtboard(doc, abId, snap)
}

export function recordExecutedStepCommand(
  cmd: SemanticCommand,
  createdIds: string[] | undefined,
  preNodeIds: Set<string> | null,
  working: ProfileDocument,
  baseAbId: string,
  out: SemanticCommand[],
): void {
  if ((cmd.type === 'node.group' || cmd.type === 'node.create_group') && createdIds?.[0]) {
    out.push({ ...deepClone(cmd), id: createdIds[0] })
    return
  }
  if (preNodeIds && isMultiIdGeneratorCommand(cmd)) {
    const postAb = working.artboards.find((a) => a.id === baseAbId) ?? working.artboards[0]
    if (!postAb) return
    const postSet = new Set(postAb.nodeIds)
    const removedIds = [...preNodeIds].filter((id) => !postSet.has(id))
    if (removedIds.length) out.push({ type: 'node.delete', ids: removedIds })
    for (const nid of postAb.nodeIds) {
      if (!preNodeIds.has(nid) && working.nodes[nid]) {
        out.push({ type: 'node.add', node: deepClone(working.nodes[nid]), artboardId: baseAbId })
      }
    }
    return
  }
  out.push(deepClone(cmd))
}

export interface LiveStepTarget {
  stepId: string
  sectionId: string
  variantId: string
  baseAbId: string
}

export function checkLiveFlowEditGuard(
  doc: ProfileDocument,
  cmd: SemanticCommand,
): { trackForStep: boolean; target: LiveStepTarget | null; error?: { ok: false; code: 'INVALID_COMMAND'; reason: string } } {
  const flow = doc.processFlow
  if (!flow || !isCanvasStepEditCommand(cmd)) return { trackForStep: false, target: null }
  const secDef = flow.sections.find((s) => s.id === flow.activeSectionId)
  const baseAbId = secDef?.baseArtboardId ?? doc.activeArtboardId
  const cmdAbId = 'artboardId' in cmd && typeof cmd.artboardId === 'string' ? cmd.artboardId : doc.activeArtboardId
  if (cmdAbId !== baseAbId) return { trackForStep: false, target: null }
  if (flow.activeStepId === 'final') {
    return {
      trackForStep: false,
      target: null,
      error: { ok: false, code: 'INVALID_COMMAND', reason: 'Final 為衍生結果檢視，請先切換至指定製程站的「出站」狀態再進行編輯' },
    }
  }
  if (flow.viewPhase === 'before') {
    return {
      trackForStep: false,
      target: null,
      error: { ok: false, code: 'INVALID_COMMAND', reason: '目前為「進站」唯讀檢視，請切換至「出站」狀態再進行編輯' },
    }
  }
  const activeVar = getActiveVariant(flow)
  return {
    trackForStep: true,
    target: {
      stepId: flow.activeStepId,
      sectionId: flow.activeSectionId,
      variantId: activeVar?.id ?? flow.activeVariantId,
      baseAbId,
    },
  }
}

export function checkFlowEditGuard(
  doc: ProfileDocument,
  cmds: SemanticCommand[],
): { trackCanvasEdits: boolean; baseAbId: string; error?: { ok: false; code: 'INVALID_COMMAND'; reason: string } } {
  const flow = doc.processFlow
  const hasFlowInit = cmds.some((c) => c.type === 'flow.init')
  const secDef = flow?.sections.find((s) => s.id === flow.activeSectionId)
  const baseAbId = secDef?.baseArtboardId ?? doc.activeArtboardId
  const trackCanvasEdits = Boolean(
    flow && !hasFlowInit && doc.activeArtboardId === baseAbId && cmds.some(isCanvasStepEditCommand),
  )
  if (trackCanvasEdits && flow) {
    if (flow.activeStepId === 'final') {
      return { trackCanvasEdits, baseAbId, error: { ok: false, code: 'INVALID_COMMAND', reason: 'Final 為衍生結果檢視，請先切換至指定製程站的「出站」狀態再進行編輯' } }
    }
    if (flow.viewPhase === 'before') {
      return { trackCanvasEdits, baseAbId, error: { ok: false, code: 'INVALID_COMMAND', reason: '目前為「進站」唯讀檢視，請切換至「出站」狀態再進行編輯' } }
    }
  }
  return { trackCanvasEdits, baseAbId }
}

export function persistCanvasEditsToTarget(
  working: ProfileDocument,
  target: LiveStepTarget,
  recordedStepCmds: SemanticCommand[],
): boolean {
  const flow = working.processFlow
  if (!flow || recordedStepCmds.length === 0) return false
  const step = flow.steps.find((s) => s.id === target.stepId)
  if (!step) return false
  const activeVar = getActiveVariant(flow, target.variantId)
  const curState = getEffectiveSectionState(step, target.sectionId, activeVar)
  if (curState.mode === 'checkpoint' || curState.mode === 'manual_override') {
    const updatedSnap = extractSnapshotFromArtboard(working, target.baseAbId)
    writeSectionState(
      flow,
      step,
      target.sectionId,
      {
        mode: curState.mode,
        checkpoint: updatedSnap,
        syncState: 'synced',
        syncReason: undefined,
        manualConfirmed: curState.mode === 'manual_override' ? true : undefined,
      },
      activeVar?.id,
    )
  } else {
    const existingCmds = curState.mode === 'delta_commands' ? (curState.commands ?? []) : []
    const nextCmds = coalesceStepCommands(existingCmds, recordedStepCmds)
    writeSectionState(
      flow,
      step,
      target.sectionId,
      {
        mode: 'delta_commands',
        commands: nextCmds,
        syncState: 'synced',
        syncReason: undefined,
      },
      activeVar?.id,
    )
  }
  markDownstreamNeedsReview(working, step.id, target.sectionId, activeVar?.id)
  return true
}

export function persistCanvasEditsToActiveStep(
  working: ProfileDocument,
  baseAbId: string,
  recordedStepCmds: SemanticCommand[],
): void {
  const flow = working.processFlow
  if (!flow || recordedStepCmds.length === 0) return
  const activeVar = getActiveVariant(flow)
  persistCanvasEditsToTarget(
    working,
    {
      stepId: flow.activeStepId,
      sectionId: flow.activeSectionId,
      variantId: activeVar?.id ?? flow.activeVariantId,
      baseAbId,
    },
    recordedStepCmds,
  )
}
