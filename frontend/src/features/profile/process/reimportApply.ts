import { deepClone, nextUid } from '../commands/operations'
import { areUnitsCompatible, convertUnitValue } from '../commands/wave2Handlers'
import { formatPreciseNumber } from '../document/sem'
import type { ProfileDocument, SpecUnit } from '../document/types'
import type { ProcessFlowModel, ProcessStepInstance, StepSectionState } from './types'
import type { ReimportDiffPreview, ReimportFieldChange, ReimportStepInput, ReimportStepPatch } from './reimportDiff'

function normalizeSpecUnit(raw?: string | null): SpecUnit | null {
  if (!raw) return null
  const t = raw.trim()
  if (!t) return null
  const lower = t.toLowerCase()
  if (lower === 'nm') return 'nm'
  if (lower === 'um' || t === 'μm' || t === 'µm') return 'um'
  if (lower === 'a' || t === 'Å' || lower === 'angstrom') return 'A'
  if (lower === 'deg' || t === '°') return 'deg'
  if (lower === 'ratio' || t === '%') return 'ratio'
  return null
}

function extractNumericParam(rawParams?: Record<string, string | number> | null): number | null {
  if (!rawParams) return null
  const v = rawParams.value
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function resolveOptionalString(existing: string | undefined, incoming: string | null | undefined) {
  if (incoming === undefined) return { next: existing, cleared: false, changed: false }
  const trimmed = incoming === null ? '' : incoming.trim()
  if (trimmed === '') return { next: undefined, cleared: Boolean(existing), changed: Boolean(existing) }
  return { next: trimmed, cleared: false, changed: (existing ?? '') !== trimmed }
}

export function computeMatchedPatchAndChanges(
  found: ProcessStepInstance,
  row: ReimportStepInput,
  newOrder: number,
): { nextPatch: ReimportStepPatch; changeDetails: ReimportFieldChange[]; hasEngineeringChange: boolean } {
  const changeDetails: ReimportFieldChange[] = []
  let hasEngineeringChange = false

  if (found.stepCode !== row.stepCode) {
    changeDetails.push({ field: 'stepCode', kind: 'changed', label: `站號 ${found.stepCode} → ${row.stepCode}`, before: found.stepCode, after: row.stepCode })
  }
  if (found.name !== row.name) {
    changeDetails.push({ field: 'name', kind: 'changed', label: `站名「${found.name}」→「${row.name}」`, before: found.name, after: row.name })
  }
  const cat = resolveOptionalString(found.category, row.category)
  if (cat.changed) {
    changeDetails.push({ field: 'category', kind: cat.cleared ? 'cleared' : 'changed', label: cat.cleared ? `分類清除（原 ${found.category}）` : `分類 ${found.category || '無'} → ${cat.next}`, before: found.category, after: cat.next })
  }
  let nextKeyStep = found.keyStep
  if (row.keyStep !== undefined && Boolean(found.keyStep) !== Boolean(row.keyStep)) {
    nextKeyStep = row.keyStep
    changeDetails.push({ field: 'keyStep', kind: 'changed', label: row.keyStep ? '關鍵站標示：否 → 是' : '關鍵站標示：是 → 否', before: String(Boolean(found.keyStep)), after: String(Boolean(row.keyStep)) })
  }
  const sheet = resolveOptionalString(found.sourceSheet, row.sourceSheet)
  if (sheet.changed && found.sourceSheet !== undefined) {
    changeDetails.push({ field: 'sourceSheet', kind: sheet.cleared ? 'cleared' : 'changed', label: sheet.cleared ? `工作表來源清除（原 ${found.sourceSheet}）` : `工作表 ${found.sourceSheet} → ${sheet.next}`, before: found.sourceSheet, after: sheet.next })
  }
  const note = resolveOptionalString(found.sourceNote, row.sourceNote)
  if (note.changed) {
    changeDetails.push({ field: 'sourceNote', kind: note.cleared ? 'cleared' : 'changed', label: note.cleared ? `備註清除（原「${found.sourceNote}」）` : '備註更新', before: found.sourceNote, after: note.next })
  }
  const sk = resolveOptionalString(found.sourceKey, row.sourceKey)
  if (sk.changed && found.sourceKey && row.sourceKey) {
    changeDetails.push({ field: 'sourceKey', kind: 'changed', label: `來源識別 ${found.sourceKey} → ${sk.next}`, before: found.sourceKey, after: sk.next })
  }

  const nextParams = row.rawParams === undefined ? found.rawParams : (row.rawParams === null ? undefined : deepClone(row.rawParams))
  const unitRes = resolveOptionalString(found.rawUnit, row.rawUnit)
  const paramsChanged = row.rawParams !== undefined && JSON.stringify(found.rawParams ?? null) !== JSON.stringify(nextParams ?? null)
  const unitChanged = unitRes.changed

  if (paramsChanged || unitChanged) {
    const oldNum = extractNumericParam(found.rawParams)
    const newNum = extractNumericParam(nextParams)
    const oldUnitNorm = normalizeSpecUnit(found.rawUnit)
    const newUnitNorm = normalizeSpecUnit(unitRes.next)
    const oldDisp = oldNum !== null ? `${formatPreciseNumber(oldNum)}${found.rawUnit ? ' ' + found.rawUnit : ''}` : (found.rawUnit ?? '無')
    const newDisp = newNum !== null ? `${formatPreciseNumber(newNum)}${unitRes.next ? ' ' + unitRes.next : ''}` : (unitRes.next ?? '無')

    if (oldNum !== null && newNum !== null && oldUnitNorm && newUnitNorm && areUnitsCompatible(oldUnitNorm, newUnitNorm)) {
      const oldInNew = convertUnitValue(oldNum, oldUnitNorm, newUnitNorm)
      const scale = Math.max(1, Math.abs(oldInNew), Math.abs(newNum))
      if (Math.abs(oldInNew - newNum) <= 1e-9 * scale) {
        changeDetails.push({ field: 'rawUnit', kind: 'unit_display_only', label: `表示單位變更 ${oldDisp} → ${newDisp}（等效工程值不變）`, before: oldDisp, after: newDisp })
      } else {
        hasEngineeringChange = true
        const oldInNm = oldUnitNorm === 'nm' || oldUnitNorm === 'um' || oldUnitNorm === 'A' ? convertUnitValue(oldNum, oldUnitNorm, 'nm') : null
        const newInNm = newUnitNorm === 'nm' || newUnitNorm === 'um' || newUnitNorm === 'A' ? convertUnitValue(newNum, newUnitNorm, 'nm') : null
        const equivNote = oldInNm !== null && newInNm !== null && oldUnitNorm !== newUnitNorm ? `，等效 ${formatPreciseNumber(oldInNm)} nm → ${formatPreciseNumber(newInNm)} nm` : ''
        changeDetails.push({ field: 'engineeringValue', kind: 'engineering_value', label: `工程值變更 ${oldDisp} → ${newDisp}${equivNote}`, before: oldDisp, after: newDisp })
      }
    } else {
      if (unitChanged) {
        hasEngineeringChange = true
        changeDetails.push({ field: 'rawUnit', kind: unitRes.cleared ? 'cleared' : 'changed', label: unitRes.cleared ? `單位清除（原 ${found.rawUnit}）` : `單位變更 ${found.rawUnit || '無'} → ${unitRes.next}`, before: found.rawUnit, after: unitRes.next })
      }
      if (paramsChanged) {
        hasEngineeringChange = true
        changeDetails.push({ field: 'rawParams', kind: nextParams === undefined ? 'cleared' : 'changed', label: nextParams === undefined ? '參數已清除' : `參數更新（${oldDisp} → ${newDisp}）`, before: oldDisp, after: newDisp })
      }
    }
  }

  return {
    nextPatch: {
      stepCode: row.stepCode, name: row.name, order: newOrder, sourceKey: sk.next, category: cat.next,
      keyStep: nextKeyStep, sourceRow: row.sourceRow !== undefined ? row.sourceRow : found.sourceRow,
      sourceSheet: sheet.next, rawParams: nextParams, rawUnit: unitRes.next, sourceNote: note.next,
    },
    changeDetails,
    hasEngineeringChange,
  }
}

export function applyReimportDiffToFlow(
  flow: ProcessFlowModel,
  doc: ProfileDocument,
  diff: ReimportDiffPreview,
  policy: 'keep' | 'remove',
  defaultMode: StepSectionState['mode'] = 'pending',
): { createdIds: string[]; affectedIds: string[]; warnings: string[] } {
  const secId = flow.activeSectionId
  const createdIds: string[] = []
  const affectedIds: string[] = []
  const nextSteps: ProcessStepInstance[] = []
  const byId = new Map(flow.steps.map((s) => [s.id, s]))

  for (const m of diff.matched) {
    const prev = byId.get(m.existingId)!
    const p = m.nextPatch
    Object.assign(prev, {
      stepCode: p.stepCode, name: p.name, order: p.order, sourceKey: p.sourceKey, category: p.category,
      keyStep: p.keyStep, sourceRow: p.sourceRow, sourceSheet: p.sourceSheet,
      rawParams: p.rawParams ? deepClone(p.rawParams) : undefined, rawUnit: p.rawUnit, sourceNote: p.sourceNote,
    })
    nextSteps.push(prev)
    affectedIds.push(prev.id)
  }

  for (const a of [...diff.added, ...diff.pendingPairing]) {
    const id = nextUid('stp')
    nextSteps.push({
      id, sourceKey: a.incoming.sourceKey ?? undefined, stepCode: a.incoming.stepCode, name: a.incoming.name,
      order: a.newOrder, category: a.incoming.category ?? undefined, keyStep: a.incoming.keyStep,
      sourceRow: a.incoming.sourceRow, sourceSheet: a.incoming.sourceSheet ?? undefined,
      rawParams: a.incoming.rawParams ? deepClone(a.incoming.rawParams) : undefined,
      rawUnit: a.incoming.rawUnit ?? undefined, sourceNote: a.incoming.sourceNote ?? undefined,
      sections: { [secId]: { sectionId: secId, mode: defaultMode, syncState: defaultMode === 'pending' ? 'pending' : 'synced' } },
    })
    createdIds.push(id)
  }

  const extraWarnings = [...diff.warnings]
  if (policy === 'keep' && diff.removed.length > 0) {
    let tailOrder = nextSteps.length + 1
    for (const r of diff.removed) { r.existing.order = tailOrder++; nextSteps.push(r.existing) }
    extraWarnings.push(`已保留 ${diff.removed.length} 個未匹配既有站點（移至流程尾端）`)
  } else if (policy === 'remove' && diff.removed.length > 0) {
    const removedIdSet = new Set(diff.removed.map((r) => r.existing.id))
    for (const v of flow.variants) { for (const rid of removedIdSet) delete v.stepOverrides[rid] }
    const affectedChecks = (doc.designChecks ?? []).filter(
      (c) => (c.stepId && removedIdSet.has(c.stepId)) || c.terms.some((t) => t.ref.stepId && removedIdSet.has(t.ref.stepId)),
    )
    if (affectedChecks.length > 0) extraWarnings.push(`已移除 ${diff.removed.length} 個站點；有 ${affectedChecks.length} 項規格規則引用已移除站點，請核對更新`)
  }

  nextSteps.sort((a, b) => a.order - b.order)
  nextSteps.forEach((s, i) => { s.order = i + 1 })
  flow.steps = nextSteps
  if (flow.activeStepId !== 'final' && !flow.steps.some((s) => s.id === flow.activeStepId)) {
    flow.activeStepId = flow.steps[0]?.id ?? 'final'
  }
  return { createdIds, affectedIds, warnings: extraWarnings }
}
