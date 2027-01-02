import type { ProfileDocument, ProvenanceSource } from '../document/types'
import { deepClone, nextUid } from '../commands/operations'
import type { CommandResult, SemanticCommand } from '../commands/types'
import {
  analyzeUpstreamImpact,
  extractSnapshotFromArtboard,
  getActiveVariant,
  hasStepDependencyCycle,
  previewReimportSteps,
} from './engine'
import { validateDesignSpecRule } from './specChecker'
import type {
  ProcessFlowModel,
  ProcessStepInstance,
  StepSectionState,
} from './types'

function ensureFlow(doc: ProfileDocument): ProcessFlowModel | null {
  return doc.processFlow ?? null
}

export function writeSectionState(
  flow: ProcessFlowModel,
  step: ProcessStepInstance,
  sectionId: string,
  patch: Partial<StepSectionState>,
  variantId?: string,
): void {
  const activeVar = getActiveVariant(flow, variantId)
  // Baseline writes directly to step.sections; experimental variants write to variant.stepOverrides so Baseline is NEVER polluted!
  const isBaseline = !activeVar || activeVar.id === flow.variants[0]?.id
  if (isBaseline) {
    const cur = step.sections[sectionId] ?? { sectionId, mode: 'pending' as const }
    step.sections[sectionId] = { ...cur, ...patch, sectionId }
  } else {
    if (!activeVar.stepOverrides[step.id]) activeVar.stepOverrides[step.id] = {}
    const cur = activeVar.stepOverrides[step.id][sectionId] ?? {}
    activeVar.stepOverrides[step.id][sectionId] = { ...cur, ...patch, sectionId }
  }
}

export function markDownstreamNeedsReview(
  doc: ProfileDocument,
  changedStepId: string,
  sectionId: string,
  variantId?: string,
): void {
  const flow = doc.processFlow
  if (!flow) return
  const impact = analyzeUpstreamImpact(doc, changedStepId, sectionId, variantId)
  if (!impact) return
  for (const sid of impact.protectedManualIds) {
    const s = flow.steps.find((st) => st.id === sid)
    if (!s) continue
    writeSectionState(
      flow,
      s,
      sectionId,
      {
        syncState: 'needs_review',
        manualConfirmed: false,
        syncReason: `上游站點已變更，保留既有人工成果並標示待核對`,
      },
      variantId,
    )
  }
  for (const sid of impact.downstreamOfManualIds) {
    const s = flow.steps.find((st) => st.id === sid)
    if (!s) continue
    writeSectionState(
      flow,
      s,
      sectionId,
      {
        syncState: 'needs_review',
        syncReason: '上游含待核對人工站，此站結果尚未確認',
      },
      variantId,
    )
  }
}

export function applyFlowCommand(
  doc: ProfileDocument,
  cmd: SemanticCommand,
  provenance: ProvenanceSource,
): CommandResult | null {
  if (cmd.type === 'flow.init') {
    const secId = cmd.sectionId?.trim() || nextUid('sec')
    const baseAbId = cmd.baseArtboardId ?? doc.activeArtboardId ?? doc.artboards[0]?.id
    const varId = nextUid('var')
    const flowId = nextUid('flow')
    const steps: ProcessStepInstance[] = []
    if (cmd.seedFromCurrentArtboard && baseAbId) {
      const snap = extractSnapshotFromArtboard(doc, baseAbId)
      const stepId = nextUid('stp')
      steps.push({
        id: stepId,
        stepCode: cmd.initialStepCode?.trim() || 'S010',
        name: cmd.initialStepName?.trim() || 'Initial Profile',
        order: 1,
        category: 'Baseline',
        keyStep: true,
        sections: {
          [secId]: {
            sectionId: secId,
            mode: 'checkpoint',
            checkpoint: snap,
            syncState: 'synced',
            syncReason: '由既有畫板建立初始基準站',
          },
        },
      })
    }
    doc.processFlow = {
      id: flowId,
      name: cmd.name.trim() || `${doc.name} Flow`,
      product: cmd.product ? deepClone(cmd.product) : undefined,
      sections: [{ id: secId, name: cmd.sectionName?.trim() || "A–A'", baseArtboardId: baseAbId }],
      activeSectionId: secId,
      variants: [
        {
          id: varId,
          name: 'Baseline',
          createdAt: new Date().toISOString(),
          stepOverrides: {},
        },
      ],
      activeVariantId: varId,
      activeStepId: steps[0]?.id ?? 'final',
      viewPhase: 'after',
      steps,
    }
    return { ok: true, createdIds: [flowId, ...steps.map((s) => s.id)] }
  }

  if (cmd.type === 'flow.import_steps') {
    let flow = ensureFlow(doc)
    if (!flow) {
      const initRes = applyFlowCommand(
        doc,
        { type: 'flow.init', name: cmd.flowName || `${doc.name} Flow`, product: cmd.product },
        provenance,
      )
      if (!initRes?.ok) return initRes
      flow = doc.processFlow!
    }
    const secId = flow.activeSectionId
    const diff = previewReimportSteps(flow.steps, cmd.rows, doc)
    const policy = cmd.unmatchedPolicy ?? (cmd.keepUnmatched === true ? 'keep' : cmd.keepUnmatched === false ? 'remove' : undefined)
    if (diff.removed.length > 0 && policy === undefined) {
      return {
        ok: false,
        code: 'INVALID_COMMAND',
        reason: `重新匯入有 ${diff.removed.length} 個既有站點未匹配（其中 ${diff.removedWithWorkCount} 站含圖面、規格、量測或變體成果），請先預覽差異並明確指定保留 (keep) 或移除 (remove)`,
      }
    }
    const createdIds: string[] = []
    const affectedIds: string[] = []
    const nextSteps: ProcessStepInstance[] = []
    const byId = new Map(flow.steps.map((s) => [s.id, s]))

    for (const m of diff.matched) {
      const prev = byId.get(m.existingId)!
      prev.stepCode = m.incoming.stepCode
      prev.name = m.incoming.name
      prev.order = m.newOrder
      prev.category = m.incoming.category ?? prev.category
      if (m.incoming.keyStep !== undefined) prev.keyStep = m.incoming.keyStep
      prev.sourceRow = m.incoming.sourceRow
      prev.sourceSheet = m.incoming.sourceSheet
      if (m.incoming.rawParams) prev.rawParams = deepClone(m.incoming.rawParams)
      prev.rawUnit = m.incoming.rawUnit ?? prev.rawUnit
      prev.sourceNote = m.incoming.sourceNote ?? prev.sourceNote
      nextSteps.push(prev)
      affectedIds.push(prev.id)
    }

    for (const a of diff.added) {
      const id = nextUid('stp')
      const mode = cmd.defaultMode ?? 'pending'
      const step: ProcessStepInstance = {
        id,
        sourceKey: a.incoming.sourceKey,
        stepCode: a.incoming.stepCode,
        name: a.incoming.name,
        order: a.newOrder,
        category: a.incoming.category,
        keyStep: a.incoming.keyStep,
        sourceRow: a.incoming.sourceRow,
        sourceSheet: a.incoming.sourceSheet,
        rawParams: a.incoming.rawParams ? deepClone(a.incoming.rawParams) : undefined,
        rawUnit: a.incoming.rawUnit,
        sourceNote: a.incoming.sourceNote,
        sections: {
          [secId]: {
            sectionId: secId,
            mode,
            syncState: mode === 'pending' ? 'pending' : 'synced',
          },
        },
      }
      nextSteps.push(step)
      createdIds.push(id)
    }

    const extraWarnings = [...diff.warnings]
    if (policy === 'keep' && diff.removed.length > 0) {
      let tailOrder = nextSteps.length + 1
      for (const r of diff.removed) {
        r.existing.order = tailOrder++
        nextSteps.push(r.existing)
      }
      extraWarnings.push(`已保留 ${diff.removed.length} 個未匹配既有站點（移至流程尾端）`)
    } else if (policy === 'remove' && diff.removed.length > 0) {
      const removedIdSet = new Set(diff.removed.map((r) => r.existing.id))
      for (const v of flow.variants) {
        for (const rid of removedIdSet) delete v.stepOverrides[rid]
      }
      const affectedChecks = (doc.designChecks ?? []).filter(
        (c) => (c.stepId && removedIdSet.has(c.stepId)) || c.terms.some((t) => t.ref.stepId && removedIdSet.has(t.ref.stepId)),
      )
      if (affectedChecks.length > 0) {
        extraWarnings.push(`已移除 ${diff.removed.length} 個站點；有 ${affectedChecks.length} 項規格規則引用已移除站點，請核對更新`)
      }
    }

    nextSteps.sort((a, b) => a.order - b.order)
    nextSteps.forEach((s, i) => { s.order = i + 1 })
    flow.steps = nextSteps
    if (cmd.sourceFile) {
      flow.sourceFile = {
        name: cmd.sourceFile.name,
        sheet: cmd.sourceFile.sheet,
        importedAt: new Date().toISOString(),
        rowCount: cmd.rows.length,
      }
    }
    if (flow.activeStepId !== 'final' && !flow.steps.some((s) => s.id === flow!.activeStepId)) {
      flow.activeStepId = flow.steps[0]?.id ?? 'final'
    }
    return { ok: true, createdIds, affectedIds, warnings: extraWarnings.length ? extraWarnings : undefined }
  }

  if (cmd.type === 'flow.step_update') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const step = flow.steps.find((s) => s.id === cmd.stepId)
    if (!step) return { ok: false, code: 'NOT_FOUND', reason: `找不到站點 ${cmd.stepId}`, targetId: cmd.stepId }
    if (cmd.stepCode !== undefined && cmd.stepCode.trim()) step.stepCode = cmd.stepCode.trim()
    if (cmd.name !== undefined && cmd.name.trim()) step.name = cmd.name.trim()
    if (cmd.category !== undefined) step.category = cmd.category.trim() || undefined
    if (cmd.keyStep !== undefined) step.keyStep = cmd.keyStep
    if (cmd.note !== undefined) {
      const secId = cmd.sectionId ?? flow.activeSectionId
      writeSectionState(flow, step, secId, { note: cmd.note }, cmd.variantId)
    }
    return { ok: true, affectedIds: [step.id] }
  }

  if (cmd.type === 'flow.step_add') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const id = cmd.id?.trim() || nextUid('stp')
    if (flow.steps.some((s) => s.id === id)) {
      return { ok: false, code: 'DUPLICATE_ID', reason: `站點識別碼 ${id} 已存在`, targetId: id }
    }
    const secId = cmd.sectionId ?? flow.activeSectionId
    const sorted = [...flow.steps].sort((a, b) => a.order - b.order)
    let insertIdx = sorted.length
    if (cmd.insertAfterStepId) {
      const idx = sorted.findIndex((s) => s.id === cmd.insertAfterStepId)
      if (idx >= 0) insertIdx = idx + 1
    } else if (cmd.insertAtIndex !== undefined) {
      insertIdx = Math.max(0, Math.min(sorted.length, cmd.insertAtIndex))
    }
    const mode = cmd.mode ?? 'pending'
    const step: ProcessStepInstance = {
      id,
      sourceKey: cmd.sourceKey,
      stepCode: cmd.stepCode.trim() || `S${String((insertIdx + 1) * 10).padStart(3, '0')}`,
      name: cmd.name.trim() || 'New Step',
      order: insertIdx + 1,
      category: cmd.category,
      keyStep: cmd.keyStep,
      rawParams: cmd.rawParams ? deepClone(cmd.rawParams) : undefined,
      rawUnit: cmd.rawUnit,
      sections: {
        [secId]: {
          sectionId: secId,
          mode,
          commands: cmd.commands ? deepClone(cmd.commands) : undefined,
          checkpoint: cmd.checkpoint ? deepClone(cmd.checkpoint) : undefined,
          upstreamStepIds: cmd.upstreamStepIds ? [...cmd.upstreamStepIds] : undefined,
          independentBranch: cmd.independentBranch,
          syncState: mode === 'pending' ? 'pending' : 'synced',
        },
      },
    }
    sorted.splice(insertIdx, 0, step)
    sorted.forEach((s, idx) => { s.order = idx + 1 })
    flow.steps = sorted
    const cycle = hasStepDependencyCycle(flow.steps, secId, getActiveVariant(flow))
    if (cycle) return { ok: false, code: 'INVALID_COMMAND', reason: `站點依賴存在循環：${cycle.join(' → ')}`, targetId: id }
    markDownstreamNeedsReview(doc, id, secId)
    return { ok: true, createdIds: [id] }
  }

  if (cmd.type === 'flow.step_delete') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const idx = flow.steps.findIndex((s) => s.id === cmd.stepId)
    if (idx < 0) return { ok: false, code: 'NOT_FOUND', reason: `找不到站點 ${cmd.stepId}`, targetId: cmd.stepId }
    flow.steps.splice(idx, 1)
    flow.steps.sort((a, b) => a.order - b.order).forEach((s, i) => { s.order = i + 1 })
    for (const v of flow.variants) delete v.stepOverrides[cmd.stepId]
    if (flow.activeStepId === cmd.stepId) flow.activeStepId = flow.steps[Math.max(0, idx - 1)]?.id ?? 'final'
    return { ok: true, affectedIds: [cmd.stepId] }
  }

  if (cmd.type === 'flow.step_reorder') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const sorted = [...flow.steps].sort((a, b) => a.order - b.order)
    const fromIdx = sorted.findIndex((s) => s.id === cmd.stepId)
    if (fromIdx < 0) return { ok: false, code: 'NOT_FOUND', reason: `找不到站點 ${cmd.stepId}`, targetId: cmd.stepId }
    const [moved] = sorted.splice(fromIdx, 1)
    const toIdx = Math.max(0, Math.min(sorted.length, cmd.targetIndex))
    sorted.splice(toIdx, 0, moved)
    sorted.forEach((s, i) => { s.order = i + 1 })
    flow.steps = sorted
    markDownstreamNeedsReview(doc, moved.id, flow.activeSectionId)
    return { ok: true, affectedIds: [moved.id] }
  }

  if (cmd.type === 'flow.step_set_mode') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const secId = cmd.sectionId ?? flow.activeSectionId
    const affected: string[] = []
    for (const stepId of cmd.stepIds) {
      const step = flow.steps.find((s) => s.id === stepId)
      if (!step) return { ok: false, code: 'NOT_FOUND', reason: `找不到站點 ${stepId}`, targetId: stepId }
      const patch: Partial<StepSectionState> = {
        mode: cmd.mode,
        syncState: cmd.mode === 'pending' ? 'pending' : 'synced',
        syncReason: cmd.reason,
        manualConfirmed: cmd.mode === 'manual_override' ? true : undefined,
      }
      if (cmd.checkpoint) patch.checkpoint = deepClone(cmd.checkpoint)
      if (cmd.commands) patch.commands = deepClone(cmd.commands)
      if (cmd.upstreamStepIds !== undefined) patch.upstreamStepIds = [...cmd.upstreamStepIds]
      if (cmd.independentBranch !== undefined) patch.independentBranch = cmd.independentBranch
      writeSectionState(flow, step, secId, patch, cmd.variantId)
      affected.push(stepId)
    }
    const cycle = hasStepDependencyCycle(flow.steps, secId, getActiveVariant(flow, cmd.variantId))
    if (cycle) return { ok: false, code: 'INVALID_COMMAND', reason: `站點依賴存在循環：${cycle.join(' → ')}` }
    if (affected.length) markDownstreamNeedsReview(doc, affected[0], secId, cmd.variantId)
    return { ok: true, affectedIds: affected }
  }

  if (cmd.type === 'flow.step_set_commands') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const step = flow.steps.find((s) => s.id === cmd.stepId)
    if (!step) return { ok: false, code: 'NOT_FOUND', reason: `找不到站點 ${cmd.stepId}`, targetId: cmd.stepId }
    const secId = cmd.sectionId ?? flow.activeSectionId
    writeSectionState(
      flow,
      step,
      secId,
      {
        mode: 'delta_commands',
        commands: deepClone(cmd.commands),
        syncState: 'synced',
        syncReason: undefined,
      },
      cmd.variantId,
    )
    markDownstreamNeedsReview(doc, step.id, secId, cmd.variantId)
    return { ok: true, affectedIds: [step.id] }
  }

  if (cmd.type === 'flow.section_add') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const id = cmd.id?.trim() || nextUid('sec')
    if (flow.sections.some((s) => s.id === id)) {
      return { ok: false, code: 'DUPLICATE_ID', reason: `切面 ${id} 已存在`, targetId: id }
    }
    flow.sections.push({
      id,
      name: cmd.name.trim() || `Section ${flow.sections.length + 1}`,
      label: cmd.label,
      baseArtboardId: cmd.baseArtboardId ?? doc.activeArtboardId,
    })
    return { ok: true, createdIds: [id] }
  }

  if (cmd.type === 'flow.variant_create') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    const id = cmd.id?.trim() || nextUid('var')
    if (flow.variants.some((v) => v.id === id)) {
      return { ok: false, code: 'DUPLICATE_ID', reason: `方案 ${id} 已存在`, targetId: id }
    }
    const base = getActiveVariant(flow, cmd.baseVariantId)
    flow.variants.push({
      id,
      name: cmd.name.trim() || `Exp ${flow.variants.length}`,
      baseVariantId: base?.id,
      baseRevisionNote: cmd.baseRevisionNote,
      createdAt: new Date().toISOString(),
      // Deep clone base overrides so modifying the new variant NEVER contaminates the source variant!
      stepOverrides: base ? deepClone(base.stepOverrides) : {},
    })
    if (cmd.activate !== false) flow.activeVariantId = id
    return { ok: true, createdIds: [id] }
  }

  if (cmd.type === 'flow.set_active') {
    const flow = ensureFlow(doc)
    if (!flow) return { ok: false, code: 'NOT_FOUND', reason: '此文件尚未建立製程 Flow' }
    if (cmd.sectionId) {
      if (!flow.sections.some((s) => s.id === cmd.sectionId)) {
        return { ok: false, code: 'NOT_FOUND', reason: `找不到切面 ${cmd.sectionId}` }
      }
      flow.activeSectionId = cmd.sectionId
    }
    if (cmd.variantId) {
      if (!flow.variants.some((v) => v.id === cmd.variantId)) {
        return { ok: false, code: 'NOT_FOUND', reason: `找不到實驗方案 ${cmd.variantId}` }
      }
      flow.activeVariantId = cmd.variantId
    }
    if (cmd.stepId) {
      if (cmd.stepId !== 'final' && !flow.steps.some((s) => s.id === cmd.stepId)) {
        return { ok: false, code: 'NOT_FOUND', reason: `找不到站點 ${cmd.stepId}` }
      }
      flow.activeStepId = cmd.stepId
    }
    if (cmd.viewPhase) flow.viewPhase = cmd.viewPhase
    return { ok: true, affectedIds: [flow.id] }
  }

  if (cmd.type === 'design_check.upsert') {
    if (provenance === 'ai_candidate') {
      return { ok: false, code: 'PROVENANCE_PROTECTED', reason: 'AI 不可自動新增或改寫設計規格檢查界限（HD-24）' }
    }
    const r = cmd.rule
    const ruleErr = validateDesignSpecRule(r)
    if (ruleErr) {
      const code = r.min !== undefined && r.max !== undefined && r.min > r.max ? 'SPEC_RANGE_INVALID' : 'INVALID_COMMAND'
      return { ok: false, code, reason: ruleErr }
    }
    if (!doc.designChecks) doc.designChecks = []
    const id = r.id?.trim() || nextUid('dchk')
    const entry = { ...deepClone(r), id, enabled: r.enabled !== false }
    const idx = doc.designChecks.findIndex((x) => x.id === id)
    if (idx >= 0) {
      doc.designChecks[idx] = entry
      return { ok: true, affectedIds: [id] }
    }
    doc.designChecks.push(entry)
    return { ok: true, createdIds: [id] }
  }

  if (cmd.type === 'design_check.delete') {
    if (provenance === 'ai_candidate') {
      return { ok: false, code: 'PROVENANCE_PROTECTED', reason: 'AI 不可刪除設計規格檢查規則（HD-24）' }
    }
    if (!doc.designChecks) return { ok: false, code: 'NOT_FOUND', reason: `找不到規格規則 ${cmd.ruleId}` }
    const idx = doc.designChecks.findIndex((x) => x.id === cmd.ruleId)
    if (idx < 0) return { ok: false, code: 'NOT_FOUND', reason: `找不到規格規則 ${cmd.ruleId}`, targetId: cmd.ruleId }
    doc.designChecks.splice(idx, 1)
    return { ok: true, affectedIds: [cmd.ruleId] }
  }

  return null
}
