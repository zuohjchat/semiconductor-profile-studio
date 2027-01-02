import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { SPROFILE_SCHEMA_VERSION, type ProfileDocument } from '../document/types'
import {
  buildStepAdoptionPlan,
  compareDocuments,
  compareStepBeforeAfter,
  compareVariantsInDocument,
} from './engine'

function makeCalibratedDoc(name = 'Compare_Test'): ProfileDocument {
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
        name: "A–A' Main",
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

describe('Phase 4 Wave 2 Comparison Engine (Step, Final, Engineering Diff, NG Trace, Adoption)', () => {
  it('traces S010 200->170nm causing S030 80->50nm (-10 below min 60) and Final 180->150nm (-10 below min 160) with 1 direct edit & 2 downstream NGs', () => {
    const bus = new ProfileCommandBus(makeCalibratedDoc('NG_Trace_Case'))
    // S010 initial oxide 200 nm
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_ox',
          type: 'layer',
          name: 'Gate Oxide',
          x: 60,
          y: 260,
          w: 500,
          h: 40,
          mat: 'oxide',
          label: 'Gate Oxide',
          thin: false,
          visible: true,
          locked: false,
          specs: { thickness: { designValue: 200, nominal: 200, min: 150, max: 250, unit: 'nm', location: 'gate_center' } },
        },
      }).ok,
    ).toBe(true)

    expect(
      bus.dispatch({
        type: 'flow.init',
        name: 'SiC Flow',
        seedFromCurrentArtboard: true,
        initialStepCode: 'S010',
        initialStepName: 'Oxide Dep',
      }).ok,
    ).toBe(true)
    const flow = bus.getDocument().processFlow!
    const secId = flow.activeSectionId
    const baseVarId = flow.variants[0].id
    const s010Id = flow.steps[0].id

    // S020: Etch step (passthrough on geometry, 120 nm etch modeled in cross-layer check)
    expect(
      bus.dispatch({
        type: 'flow.step_add',
        id: 'stp_020',
        stepCode: 'S020',
        name: 'Oxide Etch',
        mode: 'carry_forward',
        rawParams: { value: 120 },
        rawUnit: 'nm',
      }).ok,
    ).toBe(true)

    // S030: Check remaining thickness (S010 - 120 nm >= 60 nm)
    expect(
      bus.dispatch({
        type: 'flow.step_add',
        id: 'stp_030',
        stepCode: 'S030',
        name: 'Post-Etch Inspect',
        mode: 'carry_forward',
      }).ok,
    ).toBe(true)

    // S040: Add top 100 nm cap layer
    expect(
      bus.dispatch({
        type: 'flow.step_add',
        id: 'stp_040',
        stepCode: 'S040',
        name: 'Cap Dep',
        mode: 'delta_commands',
        commands: [
          {
            type: 'node.add',
            node: {
              id: 'ly_cap',
              type: 'layer',
              name: 'Cap Oxide',
              x: 60,
              y: 220,
              w: 500,
              h: 25,
              mat: 'nitride',
              label: 'Cap Oxide',
              thin: false,
              visible: true,
              locked: false,
              specs: { thickness: { designValue: 100, nominal: 100, min: 80, max: 120, unit: 'nm', location: 'gate_center' } },
            },
          },
        ],
      }).ok,
    ).toBe(true)

    // Design checks: S030 remaining >= 60 nm, Final total (remaining + 100 nm cap) >= 160 nm
    expect(
      bus.dispatchBatch([
        {
          type: 'design_check.upsert',
          rule: {
            id: 'chk_s030',
            name: 'S030 剩餘厚度',
            scope: 'step_after',
            stepId: 'stp_030',
            sectionId: secId,
            exprKind: 'difference',
            terms: [
              { ref: { stepId: 'stp_030', sectionId: secId, nodeId: 'ly_ox', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
              { ref: { constantOffset: { value: 120, unit: 'nm', label: 'S020 移除量' } }, sign: -1 },
            ],
            min: 60,
            unit: 'nm',
          },
        },
        {
          type: 'design_check.upsert',
          rule: {
            id: 'chk_final',
            name: 'Final 總厚度',
            scope: 'final',
            sectionId: secId,
            exprKind: 'sum',
            terms: [
              { ref: { sectionId: secId, nodeId: 'ly_ox', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
              { ref: { constantOffset: { value: 120, unit: 'nm', label: 'S020 移除量' } }, sign: -1 },
              { ref: { sectionId: secId, nodeId: 'ly_cap', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
            ],
            min: 160,
            unit: 'nm',
          },
        },
      ]).ok,
    ).toBe(true)

    // Create Variant B ("Plan B") and ONLY modify S010 thickness 200 -> 170 nm
    expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_b', name: 'Plan B', activate: true }).ok).toBe(true)
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after', variantId: 'var_b' })
    expect(
      bus.dispatch({
        type: 'spec.set',
        nodeId: 'ly_ox',
        paramKey: 'thickness',
        spec: { designValue: 170, nominal: 200, min: 150, max: 250, unit: 'nm', location: 'gate_center' },
      }).ok,
    ).toBe(true)

    const report = compareVariantsInDocument(bus.getDocument(), baseVarId, 'var_b', secId)
    expect(report.ngSummary.newNg).toBe(2)
    expect(report.ngSummary.directEditCount).toBe(1)
    expect(report.ngSummary.downstreamNgCount).toBe(2)

    const ngS030 = report.ngDiffs.find((n) => n.ruleId === 'chk_s030')!
    expect(ngS030.category).toBe('new_ng')
    expect(ngS030.baselineValue).toBe(80)
    expect(ngS030.compareValue).toBe(50)
    expect(ngS030.violationAmount).toBe(10)
    expect(ngS030.violationSide).toBe('below')
    expect(ngS030.causeKind).toBe('upstream_propagation')
    expect(ngS030.rootCauseChain[0].stepId).toBe(s010Id)
    expect(ngS030.rootCauseChain[0].evidence).toContain('200 → 170')

    const ngFinal = report.ngDiffs.find((n) => n.ruleId === 'chk_final')!
    expect(ngFinal.category).toBe('new_ng')
    expect(ngFinal.baselineValue).toBe(180)
    expect(ngFinal.compareValue).toBe(150)
    expect(ngFinal.violationAmount).toBe(10)
    expect(ngFinal.violationSide).toBe('below')
    expect(ngFinal.causeKind).toBe('upstream_propagation')
    expect(ngFinal.rootCauseChain[0].stepId).toBe(s010Id)
  })

  it('computes Engineering Diff accurately (1.50 -> 1.85 um = +0.35 um / +23.33%), zero baseline, unit conversion, and blocks fake quantitative deltas', () => {
    const baseDoc = makeCalibratedDoc('Base')
    baseDoc.artboards[0].nodeIds = ['t1', 't_zero', 't_loc', 't_uncal']
    baseDoc.nodes = {
      t1: {
        id: 't1', type: 'trench', name: 'Main Trench', x: 100, y: 100, w: 80, h: 150, taper: 6, radius: 4,
        fillMat: 'poly', lowerFillMat: 'poly', oxideMat: 'oxide', oxideThick: 5, bottomEtch: false, splitPoly: false, fillHeightRatio: 1, visible: true, locked: false,
        specs: { depth: { designValue: 1.5, nominal: 1.5, min: 1.3, max: 1.7, unit: 'um', location: 'center' } },
      },
      t_zero: {
        id: 't_zero', type: 'layer', name: 'Zero Base', x: 10, y: 10, w: 100, h: 10, mat: 'oxide', label: 'Z', thin: false, visible: true, locked: false,
        specs: { thickness: { designValue: 0, unit: 'nm' } },
      },
      t_loc: {
        id: 't_loc', type: 'layer', name: 'Loc Layer', x: 10, y: 30, w: 100, h: 10, mat: 'oxide', label: 'L', thin: false, visible: true, locked: false,
        specs: { thickness: { designValue: 50, unit: 'nm', location: 'left_sidewall' } },
      },
      t_uncal: {
        id: 't_uncal', type: 'layer', name: 'No Val', x: 10, y: 50, w: 100, h: 10, mat: 'oxide', label: 'U', thin: false, visible: true, locked: false,
        specs: { thickness: { nominal: 50, unit: 'nm' } },
      },
    }

    const cmpDoc = JSON.parse(JSON.stringify(baseDoc)) as ProfileDocument
    cmpDoc.name = 'Compare'
    cmpDoc.nodes.t1.specs!.depth.designValue = 1.85
    cmpDoc.nodes.t_zero.specs!.thickness.designValue = 50
    cmpDoc.nodes.t_loc.specs!.thickness.location = 'bottom'
    cmpDoc.nodes.t_loc.specs!.thickness.designValue = 70

    const rep = compareDocuments(baseDoc, cmpDoc)
    const d1 = rep.engineeringDiffs.find((e) => e.nodeId === 't1')!
    expect(d1.reliability).toBe('quantitative')
    expect(d1.delta).toBeCloseTo(0.35, 6)
    expect(d1.deltaDisplay).toBe('+0.35 μm')
    expect(d1.percentDelta).toBeCloseTo(23.3333, 2)
    expect(d1.percentDisplay).toBe('+23.33%')

    const dZero = rep.engineeringDiffs.find((e) => e.nodeId === 't_zero')!
    expect(dZero.delta).toBe(50)
    expect(dZero.percentDelta).toBeUndefined()
    expect(dZero.percentDisplay).toContain('零基準')

    const dLoc = rep.engineeringDiffs.find((e) => e.nodeId === 't_loc')!
    expect(dLoc.reliability).toBe('different_location')
    expect(dLoc.delta).toBeUndefined()

    const dUncal = rep.engineeringDiffs.find((e) => e.nodeId === 't_uncal')!
    expect(dUncal.reliability).toBe('insufficient_data')
    expect(dUncal.delta).toBeUndefined()
  })

  it('distinguishes style-only changes from engineering changes, spec-version-only NG, and step-by-step adoption protection', () => {
    const bus = new ProfileCommandBus(makeCalibratedDoc('Style_And_Adopt'))
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_a', type: 'layer', name: 'Oxide A', x: 50, y: 200, w: 300, h: 40, mat: 'oxide', label: 'Oxide A',
          thin: false, visible: true, locked: false,
          specs: { thickness: { designValue: 100, min: 80, max: 120, unit: 'nm' } },
        },
      }).ok,
    ).toBe(true)
    expect(bus.dispatch({ type: 'flow.init', name: 'F', seedFromCurrentArtboard: true, initialStepCode: 'S010', initialStepName: 'Dep' }).ok).toBe(true)
    const s010Id = bus.getDocument().processFlow!.steps[0].id
    const baseVarId = bus.getDocument().processFlow!.variants[0].id

    // Style-only variant: only change label text, zero geometry/spec change
    expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_style', name: 'Style Only', activate: true }).ok).toBe(true)
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after', variantId: 'var_style' })
    expect(bus.dispatch({ type: 'node.update', id: 'ly_a', patch: { label: 'Oxide A (Rev)' } }).ok).toBe(true)

    const styleRep = compareVariantsInDocument(bus.getDocument(), baseVarId, 'var_style')
    expect(styleRep.finalDiff.hasEngineeringChanges).toBe(false)
    expect(styleRep.stepDiffs[0].hasStyleOnlyChange).toBe(true)
    expect(styleRep.stepDiffs[0].nodeDiffSummary.styleOnly).toBe(1)

    // Add S020 manual_override step on baseline and verify step-by-step adoption protects it!
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after', variantId: baseVarId })
    expect(bus.dispatch({ type: 'flow.step_add', id: 'stp_020', stepCode: 'S020', name: 'Manual Tune', mode: 'manual_override' }).ok).toBe(true)
    const blockedManual = buildStepAdoptionPlan(bus.getDocument(), 'var_style', baseVarId, ['stp_020'])
    expect(blockedManual.ok).toBe(false)
    expect(blockedManual.protectedSteps.length).toBe(1)

    // Step-by-step adoption of S010 from var_style creates an isolated working result based on var_target,
    // supports 1x Undo/Redo, and never mutates var_target or the original Baseline!
    expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_target', name: 'Exp Target', baseVariantId: baseVarId, activate: false }).ok).toBe(true)
    const plan = buildStepAdoptionPlan(bus.getDocument(), 'var_style', 'var_target', [s010Id])
    expect(plan.ok).toBe(true)
    expect(plan.workingVariantId).toBeTruthy()
    expect(plan.baselineVariantId).toBe('var_target')
    expect(bus.dispatchBatch(plan.commands).ok).toBe(true)
    const workingId = plan.workingVariantId!
    const afterAdopt = compareVariantsInDocument(bus.getDocument(), baseVarId, workingId)
    expect(afterAdopt.stepDiffs[0].nodeDiffSummary.styleOnly).toBe(1)
    const targetUnchanged = compareVariantsInDocument(bus.getDocument(), baseVarId, 'var_target')
    expect(targetUnchanged.stepDiffs[0].nodeDiffSummary.styleOnly).toBe(0)
    expect(bus.undo()).toBe(true)
    expect(bus.getDocument().processFlow!.variants.some((v) => v.id === workingId)).toBe(false)
    expect(bus.redo()).toBe(true)
    const afterRedo = compareVariantsInDocument(bus.getDocument(), baseVarId, workingId)
    expect(afterRedo.stepDiffs[0].nodeDiffSummary.styleOnly).toBe(1)
    expect(bus.undo()).toBe(true)
    const afterUndo = compareVariantsInDocument(bus.getDocument(), baseVarId, 'var_target')
    expect(afterUndo.stepDiffs[0].nodeDiffSummary.styleOnly).toBe(0)

    // Before vs After single step comparison
    const ba = compareStepBeforeAfter(bus.getDocument(), s010Id)
    expect(ba.finalDiff.nodeDiffs.some((n) => n.nodeId === 'ly_a' && n.status === 'added')).toBe(true)

    // Spec-version-only change (only rule min/max tightened, zero design value change!)
    const docV1 = makeCalibratedDoc('SpecV1')
    docV1.artboards[0].nodeIds = ['ly_a']
    docV1.nodes = { ly_a: bus.getDocument().nodes.ly_a }
    docV1.designChecks = [{
      id: 'chk_v', name: 'Oxide Spec', scope: 'single_doc', exprKind: 'single_value',
      terms: [{ ref: { nodeId: 'ly_a', paramKey: 'thickness' }, sign: 1 }], min: 90, max: 120, unit: 'nm',
    }]
    const docV2 = JSON.parse(JSON.stringify(docV1)) as ProfileDocument
    docV2.designChecks![0].min = 110 // tightened spec version!
    const specVerRep = compareDocuments(docV1, docV2)
    expect(specVerRep.ngDiffs[0].category).toBe('new_ng')
    expect(specVerRep.ngDiffs[0].causeKind).toBe('spec_version_change')
  })
})
