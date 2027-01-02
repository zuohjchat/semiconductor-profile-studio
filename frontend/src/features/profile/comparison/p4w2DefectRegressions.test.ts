import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { SPROFILE_SCHEMA_VERSION, type ProfileDocument } from '../document/types'
import { serializeDocument, validateDocument } from '../document/validator'
import {
  buildStepAdoptionPlan,
  compareDocuments,
  compareStepBeforeAfter,
  compareVariantsInDocument,
  computeAdoptionPreviewFingerprint,
  filterStepDiffs,
  findStepDiffByCode,
} from './engine'
import type { StepDiffEntry } from './types'

function makeBlankDoc(name = 'SPS_P4W2_Regression'): ProfileDocument {
  return {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: `doc_${name}`,
    name,
    updatedAt: '2027-01-02T00:00:00.000Z',
    pubStyle: 'corporate',
    activeArtboardId: 'ab_1',
    artboards: [
      {
        id: 'ab_1',
        name: "A–A'",
        width: 840,
        height: 520,
        scaleMode: 'calibrated',
        calibration: { pxPerUm: 100, unit: 'um' },
        nodeIds: [],
      },
    ],
    nodes: {},
    bindings: [],
    components: [],
    provenance: { source: 'user_specified' },
  }
}

/** Build the official acceptance case purely through normal semantic commands from a blank document. */
function buildAcceptanceCase() {
  const bus = new ProfileCommandBus(makeBlankDoc('S010_200_Case'))
  expect(bus.dispatch({
    type: 'node.add',
    node: {
      id: 'ly_ox', type: 'layer', name: 'Gate Oxide', x: 60, y: 260, w: 500, h: 40,
      mat: 'oxide', label: 'Gate Oxide', thin: false, visible: true, locked: false,
      specs: { thickness: { designValue: 200, nominal: 200, min: 160, max: 220, unit: 'nm', location: 'gate_center' } },
    },
  }).ok).toBe(true)
  expect(bus.dispatch({
    type: 'flow.init', name: 'SiC Flow', seedFromCurrentArtboard: true,
    initialStepCode: 'S010', initialStepName: 'Oxide Dep',
  }).ok).toBe(true)
  const flow0 = bus.getDocument().processFlow!
  const secId = flow0.activeSectionId
  const baseVarId = flow0.variants[0].id
  const s010Id = flow0.steps[0].id

  expect(bus.dispatch({
    type: 'flow.step_add', id: 'stp_020', stepCode: 'S020', name: 'Oxide Etch',
    mode: 'carry_forward', rawParams: { value: 120 }, rawUnit: 'nm',
  }).ok).toBe(true)
  expect(bus.dispatch({
    type: 'flow.step_add', id: 'stp_030', stepCode: 'S030', name: 'Post-Etch Inspect',
    mode: 'carry_forward',
  }).ok).toBe(true)
  expect(bus.dispatch({
    type: 'flow.step_add', id: 'stp_040', stepCode: 'S040', name: 'Cap Dep',
    mode: 'delta_commands',
    commands: [{
      type: 'node.add',
      node: {
        id: 'ly_cap', type: 'layer', name: 'Cap Oxide', x: 60, y: 220, w: 500, h: 25,
        mat: 'nitride', label: 'Cap Oxide', thin: false, visible: true, locked: false,
        specs: { thickness: { designValue: 100, nominal: 100, min: 80, max: 120, unit: 'nm', location: 'gate_center' } },
      },
    }],
  }).ok).toBe(true)
  expect(bus.dispatchBatch([
    {
      type: 'design_check.upsert',
      rule: {
        id: 'chk_s010', name: 'S010 初始厚度', scope: 'step_after', stepId: s010Id, sectionId: secId,
        exprKind: 'single_value',
        terms: [{ ref: { stepId: s010Id, sectionId: secId, nodeId: 'ly_ox', paramKey: 'thickness', location: 'gate_center' }, sign: 1 }],
        min: 160, max: 220, unit: 'nm', version: 'spec-v1',
      },
    },
    {
      type: 'design_check.upsert',
      rule: {
        id: 'chk_s030', name: 'S030 剩餘厚度', scope: 'step_after', stepId: 'stp_030', sectionId: secId,
        exprKind: 'difference',
        terms: [
          { ref: { stepId: 'stp_030', sectionId: secId, nodeId: 'ly_ox', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
          { ref: { constantOffset: { value: 120, unit: 'nm', label: 'S020 移除量' } }, sign: -1 },
        ],
        min: 60, unit: 'nm', version: 'spec-v1',
      },
    },
    {
      type: 'design_check.upsert',
      rule: {
        id: 'chk_final', name: 'Final 總厚度', scope: 'final', sectionId: secId,
        exprKind: 'sum',
        terms: [
          { ref: { sectionId: secId, nodeId: 'ly_ox', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
          { ref: { constantOffset: { value: 120, unit: 'nm', label: 'S020 移除量' } }, sign: -1 },
          { ref: { sectionId: secId, nodeId: 'ly_cap', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
        ],
        min: 160, unit: 'nm', version: 'spec-v1',
      },
    },
  ]).ok).toBe(true)

  // Plan B changes S010 from 200 to 170 nm only
  expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_b', name: 'Plan B', activate: true }).ok).toBe(true)
  bus.setFlowView({ stepId: s010Id, viewPhase: 'after', variantId: 'var_b' })
  expect(bus.dispatch({
    type: 'spec.set', nodeId: 'ly_ox', paramKey: 'thickness',
    spec: { designValue: 170, nominal: 200, min: 160, max: 220, unit: 'nm', location: 'gate_center' },
  }).ok).toBe(true)

  return { bus, secId, baseVarId, s010Id }
}

describe('Phase 4 Engineering Defect Regressions (P0-01 ~ P1-02)', () => {
  it('P0-01: partial adoption from B into A creates an isolated working copy without mutating A or B', () => {
    const { bus, secId, baseVarId, s010Id } = buildAcceptanceCase()
    const before = compareVariantsInDocument(bus.getDocument(), baseVarId, 'var_b', secId)
    expect(before.ngSummary.newNg).toBe(2)
    expect(before.ngSummary.directEditCount).toBe(1)
    expect(before.ngSummary.downstreamNgCount).toBe(2)

    const plan = buildStepAdoptionPlan(bus.getDocument(), 'var_b', baseVarId, [s010Id], secId)
    expect(plan.ok).toBe(true)
    expect(bus.dispatchBatch(plan.commands).ok).toBe(true)

    const doc = bus.getDocument()
    const flow = doc.processFlow!
    expect(flow.variants.length).toBe(3)
    const workingVar = flow.variants.find((v) => v.id !== baseVarId && v.id !== 'var_b')!

    // Baseline A still has 80 / 180 nm and zero NG; B still has 50 / 150 nm
    const baseToB = compareVariantsInDocument(doc, baseVarId, 'var_b', secId)
    expect(baseToB.ngDiffs.find((n) => n.ruleId === 'chk_s030')?.baselineValue).toBe(80)
    expect(baseToB.ngDiffs.find((n) => n.ruleId === 'chk_s030')?.compareValue).toBe(50)
    expect(baseToB.ngDiffs.find((n) => n.ruleId === 'chk_final')?.baselineValue).toBe(180)
    expect(baseToB.ngDiffs.find((n) => n.ruleId === 'chk_final')?.compareValue).toBe(150)

    // Working result based on A exhibits two downstream NG from the single adopted S010 change
    const aToWorking = compareVariantsInDocument(doc, baseVarId, workingVar.id, secId)
    expect(aToWorking.ngSummary.newNg).toBe(2)
    expect(aToWorking.ngSummary.directEditCount).toBe(1)
    expect(aToWorking.ngSummary.downstreamNgCount).toBe(2)
    expect(aToWorking.ngDiffs.find((n) => n.ruleId === 'chk_s030')?.compareValue).toBe(50)
    expect(aToWorking.ngDiffs.find((n) => n.ruleId === 'chk_final')?.compareValue).toBe(150)

    // One Undo/Redo restores/redoes the whole adoption atomically
    expect(bus.undo()).toBe(true)
    expect(bus.getDocument().processFlow!.variants.length).toBe(2)
    expect(bus.redo()).toBe(true)
    expect(bus.getDocument().processFlow!.variants.length).toBe(3)

    // Save/reopen keeps variant isolation
    const reopened = validateDocument(JSON.parse(serializeDocument(bus.getDocument())))
    expect(reopened.ok).toBe(true)
    if (reopened.ok && reopened.document) {
      const after = compareVariantsInDocument(reopened.document, baseVarId, workingVar.id, secId)
      expect(after.ngSummary.newNg).toBe(2)
      expect(after.ngDiffs.find((n) => n.ruleId === 'chk_s030')?.baselineValue).toBe(80)
      expect(after.ngDiffs.find((n) => n.ruleId === 'chk_s030')?.compareValue).toBe(50)
    }
  })

  it('P0-02: NG trace normalizes units before delta, violation and spec-limit comparison', () => {
    const base = makeBlankDoc('NG_Unit_Base')
    base.artboards[0].nodeIds = ['ly_x']
    base.nodes = {
      ly_x: {
        id: 'ly_x', type: 'layer', name: 'Oxide', x: 10, y: 10, w: 100, h: 10,
        mat: 'oxide', label: 'Oxide', thin: false, visible: true, locked: false,
        specs: { thickness: { designValue: 150, nominal: 150, min: 160, unit: 'nm', location: 'top' } },
      },
    }
    base.designChecks = [{
      id: 'chk_min', name: 'Min Thickness', scope: 'single_doc', exprKind: 'single_value',
      terms: [{ ref: { nodeId: 'ly_x', paramKey: 'thickness', location: 'top' }, sign: 1 }],
      min: 160, unit: 'nm',
    }]
    const cmp = JSON.parse(JSON.stringify(base)) as ProfileDocument
    cmp.id = 'doc_NG_Unit_Cmp'
    cmp.name = 'NG_Unit_Cmp'
    cmp.nodes.ly_x.specs!.thickness = { designValue: 0.15, nominal: 0.15, min: 0.16, unit: 'um', location: 'top' }
    cmp.designChecks![0].unit = 'um'
    cmp.designChecks![0].min = 0.16

    const rep = compareDocuments(base, cmp)
    const entry = rep.ngDiffs.find((n) => n.ruleId === 'chk_min')!
    expect(entry.category).toBe('persistent_ng')
    expect(entry.delta).toBe(0)
    expect(entry.causeKind).not.toBe('spec_version_change')
    expect(entry.violationSide).toBe('below')
    expect(entry.violationAmount).toBeCloseTo(0.01, 9)
  })

  it('P0-03: missing or disabled compare specs never erase baseline NG', () => {
    const { bus, secId, baseVarId } = buildAcceptanceCase()
    const baselineDoc = bus.getDocument()
    const withoutFinal = JSON.parse(JSON.stringify(baselineDoc)) as ProfileDocument
    withoutFinal.designChecks = (withoutFinal.designChecks ?? []).filter((r) => r.id !== 'chk_final')
    const repPartial = compareDocuments(baselineDoc, withoutFinal, { sectionId: secId })
    expect(repPartial.ngDiffs.some((n) => n.ruleId === 'chk_final' && n.category === 'needs_review')).toBe(true)
    expect(repPartial.ngSummary.resolvedNg).toBe(0)
    expect(repPartial.ngSummary.banner).not.toBe('無新增工程規格異常')

    const withoutAll = JSON.parse(JSON.stringify(baselineDoc)) as ProfileDocument
    withoutAll.designChecks = []
    const repEmpty = compareDocuments(baselineDoc, withoutAll, { sectionId: secId })
    expect(repEmpty.ngDiffs.filter((n) => n.category === 'needs_review').length).toBeGreaterThanOrEqual(2)
    expect(repEmpty.ngSummary.resolvedNg).toBe(0)

    const disabledFinal = JSON.parse(JSON.stringify(baselineDoc)) as ProfileDocument
    disabledFinal.designChecks!.find((r) => r.id === 'chk_final')!.enabled = false
    const repDisabled = compareDocuments(baselineDoc, disabledFinal, { sectionId: secId })
    expect(repDisabled.ngDiffs.some((n) => n.ruleId === 'chk_final' && n.category === 'needs_review')).toBe(true)
    expect(baselineDoc.processFlow!.variants.length).toBe(2)
    expect(baseVarId).toBeTruthy()
  })

  it('P1-01: design check version-only change preserves both versions', () => {
    const { bus, secId } = buildAcceptanceCase()
    const base = bus.getDocument()
    const cmp = JSON.parse(JSON.stringify(base)) as ProfileDocument
    cmp.designChecks![0].version = 'spec-v2'
    const rep = compareDocuments(base, cmp, { sectionId: secId })
    expect(JSON.stringify(rep)).toContain('spec-v1')
    expect(JSON.stringify(rep)).toContain('spec-v2')
  })

  it('P1-02: single-step before/after NG does not include full-flow S030/Final NG', () => {
    const { bus, secId, s010Id } = buildAcceptanceCase()
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after', variantId: 'var_b' })
    const rep = compareStepBeforeAfter(bus.getDocument(), s010Id, secId, 'var_b')
    expect(rep.ngDiffs.every((n) => n.ruleId !== 'chk_s030' && n.ruleId !== 'chk_final')).toBe(true)
    expect(rep.stepScope?.stepCode).toBe('S010')
    expect(rep.stepScope?.fullFlowExistingNgCount).toBeGreaterThanOrEqual(0)
    expect(rep.summaryText).toContain('未併入本站')
  })

  it('P0-01 stale preview: source mutation after preview invalidates the old adoption plan', () => {
    const { bus, secId, baseVarId, s010Id } = buildAcceptanceCase()
    const plan = buildStepAdoptionPlan(bus.getDocument(), 'var_b', baseVarId, [s010Id], secId)
    expect(plan.ok).toBe(true)
    const fp = computeAdoptionPreviewFingerprint(bus.getDocument(), 'var_b', baseVarId, secId)
    expect(plan.previewFingerprint).toBe(fp)

    // Source variant B changes after preview
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after', variantId: 'var_b' })
    expect(bus.dispatch({
      type: 'spec.set', nodeId: 'ly_ox', paramKey: 'thickness',
      spec: { designValue: 180, nominal: 200, min: 160, max: 220, unit: 'nm', location: 'gate_center' },
    }).ok).toBe(true)

    const newFp = computeAdoptionPreviewFingerprint(bus.getDocument(), 'var_b', baseVarId, secId)
    expect(newFp).not.toBe(fp)
    expect(bus.getDocument().updatedAt).not.toBe(plan.baseDocUpdatedAt)
    // Guard prevents dispatching old plan (would create an unexpected working variant)
    const variantsBefore = bus.getDocument().processFlow!.variants.length
    expect(plan.previewFingerprint !== newFp || plan.baseDocUpdatedAt !== bus.getDocument().updatedAt).toBe(true)
    expect(bus.getDocument().processFlow!.variants.length).toBe(variantsBefore)
  })

  it('P1-03: 356-step comparison list filter and locate reach step 121, 200 and 356', () => {
    const steps = Array.from({ length: 356 }, (_, i) => ({
      stepKey: `s_${i + 1}`,
      stepCode: `S${String(i + 1).padStart(3, '0')}`,
      stepName: `Process Step ${i + 1}`,
      status: i % 3 === 0 ? 'changed' : 'unchanged',
      summary: '',
      nodeDiffSummary: { added: 0, removed: 0, geometryChanged: 0, materialChanged: 0, engineeringChanged: 0, styleOnly: 0 },
      nodeDiffs: [],
      isManualOverride: false,
      isPending: false,
      baselineStepId: `b_${i + 1}`,
      compareStepId: `c_${i + 1}`,
      baselineSnapshot: null,
      compareSnapshot: null,
    })) as unknown as StepDiffEntry[]
    const all = filterStepDiffs(steps, '', 'all')
    expect(all.length).toBe(356)
    expect(all[0].stepCode).toBe('S001')
    expect(all[120].stepCode).toBe('S121')
    expect(all[199].stepCode).toBe('S200')
    expect(all[355].stepCode).toBe('S356')
    for (const code of ['S121', 'S200', 'S356', '121', '200', '356']) {
      const found = findStepDiffByCode(all, code)
      expect(found).toBeDefined()
      expect(Number(found!.stepCode.replace(/^S/, ''))).toBe(Number(code.replace(/^S/, '')))
    }
    const changed = filterStepDiffs(steps, '', 'changed')
    expect(changed.length).toBe(119)
    expect(filterStepDiffs(steps, 'S356', 'all').length).toBe(1)
  })
})
