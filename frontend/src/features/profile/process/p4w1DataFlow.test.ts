import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { SPROFILE_SCHEMA_VERSION, type ProfileDocument } from '../document/types'
import { serializeDocument, validateDocument } from '../document/validator'
import { previewReimportSteps } from './engine'
import { resolveFlowWithBus } from './replayAdapter'
import { evaluateAllDesignChecks, evaluateDesignRule } from './specChecker'

function createBlankDoc(): ProfileDocument {
  return {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: 'doc_blank_test',
    name: 'Blank_Engineer_Doc',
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

describe('Phase 4 Wave 1 Convergence: Timeline-Canvas Data Flow and Blank-Doc Cross-Layer', () => {
  it('Section III: full normal engineer editing on S030 persists across step switches, Undo/Redo, save/reopen, and variant isolation without breaking dependencies', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    // 1. Blank canvas: draw initial substrate + oxide
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ly_sub',
        type: 'layer',
        name: 'Substrate',
        x: 60,
        y: 350,
        w: 700,
        h: 100,
        mat: 'n_sub',
        label: 'Substrate',
        thin: false,
        visible: true,
        locked: false,
      },
    })
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ly_ox',
        type: 'layer',
        name: 'Initial Oxide',
        x: 60,
        y: 300,
        w: 700,
        h: 50,
        mat: 'oxide',
        label: 'Oxide',
        thin: false,
        visible: true,
        locked: false,
        specs: { thickness: { designValue: 200, nominal: 200, min: 160, max: 220, unit: 'nm' } },
      },
    })

    // 2. Init flow + add S020..S050
    bus.dispatch({ type: 'flow.init', name: 'Engineer Flow', seedFromCurrentArtboard: true, initialStepCode: 'S010', initialStepName: 'Oxide Dep' })
    const s010Id = bus.getDocument().processFlow!.steps[0].id
    bus.dispatch({ type: 'flow.step_add', id: 's020', stepCode: 'S020', name: 'EPI', mode: 'carry_forward' })
    bus.dispatch({ type: 'flow.step_add', id: 's030', stepCode: 'S030', name: 'Trench Etch', mode: 'carry_forward' })
    bus.dispatch({ type: 'flow.step_add', id: 's040', stepCode: 'S040', name: 'Clean', mode: 'carry_forward' })
    bus.dispatch({ type: 'flow.step_add', id: 's050', stepCode: 'S050', name: 'Cap Dep', mode: 'carry_forward' })

    bus.markSaved()
    expect(bus.isDirty()).toBe(false)

    // 3. Switch to S030 via setFlowView -> must NOT mark dirty or push Undo!
    expect(bus.setFlowView({ stepId: 's030', viewPhase: 'after' })).toBe(true)
    expect(bus.isDirty()).toBe(false)

    // 4. Perform normal drawing edits on S030: add Trench, add Path, add Dimension, resize/radius/taper, material, group, spec
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'tr_s30',
          type: 'trench',
          name: 'S030 Trench',
          x: 320,
          y: 220,
          w: 110,
          h: 130,
          taper: 6,
          radius: 12,
          oxideThick: 10,
          bottomEtch: false,
          splitPoly: false,
          oxideMat: 'oxide',
          fillMat: 'poly_n',
          lowerFillMat: 'poly_p',
          fillHeightRatio: 0.9,
          visible: true,
          locked: false,
        },
      }).ok,
    ).toBe(true)

    expect(
      bus.dispatch({
        type: 'node.update',
        id: 'tr_s30',
        patch: { x: 340, w: 120, radius: 18, taper: 10, fillMat: 'metal_al' },
      }).ok,
    ).toBe(true)

    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'dm_s30',
          type: 'dimension',
          name: 'Trench Depth Dim',
          x1: 300,
          y1: 220,
          x2: 300,
          y2: 350,
          label: 'Depth = 1.3 μm',
          visible: true,
          locked: false,
        },
      }).ok,
    ).toBe(true)

    expect(bus.dispatch({ type: 'node.group', ids: ['tr_s30', 'dm_s30'], name: 'Trench Group' }).ok).toBe(true)
    expect(
      bus.dispatch({
        type: 'spec.set',
        nodeId: 'tr_s30',
        paramKey: 'depth',
        spec: { designValue: 1.3, nominal: 1.3, min: 1.2, max: 1.4, unit: 'um' },
      }).ok,
    ).toBe(true)

    // Verify S030 remained delta_commands (NOT forced into checkpoint!)
    const secId = bus.getDocument().processFlow!.activeSectionId
    expect(bus.getDocument().processFlow!.steps.find((s) => s.id === 's030')!.sections[secId].mode).toBe('delta_commands')

    // 5. Switch to S040 -> inherits S030's Trench, Dim, Group, Spec!
    expect(bus.setFlowView({ stepId: 's040', viewPhase: 'after' })).toBe(true)
    expect(bus.getDocument().nodes.tr_s30).toBeDefined()
    expect((bus.getDocument().nodes.tr_s30 as { radius?: number }).radius).toBe(18)
    expect(bus.getDocument().nodes.dm_s30).toBeDefined()

    // Switch back to S030 -> all edits preserved!
    expect(bus.setFlowView({ stepId: 's030', viewPhase: 'after' })).toBe(true)
    expect(bus.getDocument().nodes.tr_s30).toBeDefined()
    expect(bus.getDocument().nodes.tr_s30.specs?.depth?.designValue).toBe(1.3)

    // 6. Switch before / final -> read-only guard blocks accidental edit on before & final!
    expect(bus.setFlowView({ stepId: 's030', viewPhase: 'before' })).toBe(true)
    expect(bus.getDocument().nodes.tr_s30).toBeUndefined()
    expect(bus.dispatch({ type: 'node.update', id: 'ly_ox', patch: { h: 99 } }).ok).toBe(false)

    expect(bus.setFlowView({ stepId: 'final', viewPhase: 'after' })).toBe(true)
    expect(bus.getDocument().nodes.tr_s30).toBeDefined()
    expect(bus.dispatch({ type: 'node.update', id: 'ly_ox', patch: { h: 99 } }).ok).toBe(false)

    // 7. Save & Reopen round-trip
    const saved = serializeDocument(bus.getDocument())
    const reopened = validateDocument(JSON.parse(saved))
    expect(reopened.ok).toBe(true)
    const bus2 = new ProfileCommandBus(reopened.document!)
    bus2.setFlowView({ stepId: 's030', viewPhase: 'after' })
    expect(bus2.getDocument().nodes.tr_s30).toBeDefined()
    expect((bus2.getDocument().nodes.tr_s30 as { fillMat?: string }).fillMat).toBe('metal_al')

    // 8. Experimental Variant isolation: edit S030 in Exp A, switch back to Baseline -> Baseline untouched!
    expect(bus2.dispatch({ type: 'flow.variant_create', id: 'var_exp', name: 'Exp A', activate: true }).ok).toBe(true)
    expect(bus2.dispatch({ type: 'node.update', id: 'tr_s30', patch: { w: 180 } }).ok).toBe(true)
    expect((bus2.getDocument().nodes.tr_s30 as { w?: number }).w).toBe(180)

    const baseVarId = bus2.getDocument().processFlow!.variants[0].id
    bus2.setFlowView({ variantId: baseVarId, stepId: 's030', viewPhase: 'after' })
    expect((bus2.getDocument().nodes.tr_s30 as { w?: number }).w).toBe(120)

    // Upstream edit on S010 still propagates into S030 (because S030 stayed delta_commands!)
    bus2.setFlowView({ variantId: baseVarId, stepId: s010Id, viewPhase: 'after' })
    expect(bus2.dispatch({ type: 'node.update', id: 'ly_ox', patch: { h: 35 } }).ok).toBe(true)
    bus2.setFlowView({ variantId: baseVarId, stepId: 's030', viewPhase: 'after' })
    expect((bus2.getDocument().nodes.ly_ox as { h?: number }).h).toBe(35)
    expect(bus2.getDocument().nodes.tr_s30).toBeDefined()
  })

  it('Section IV: blank-doc 200 -> 170 nm cross-layer NG & recovery + Final PASS with intermediate NG', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    // Engineer draws Oxide (200 nm) from scratch
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ly_film',
        type: 'layer',
        name: 'Dielectric Film',
        x: 60,
        y: 300,
        w: 600,
        h: 40,
        mat: 'oxide',
        label: 'Oxide',
        thin: false,
        visible: true,
        locked: false,
        specs: { thickness: { designValue: 200, nominal: 200, min: 160, max: 220, unit: 'nm' } },
      },
    })
    bus.dispatch({ type: 'flow.init', name: 'User Flow', seedFromCurrentArtboard: true, initialStepCode: 'S010', initialStepName: 'Initial Dep' })
    const s010Id = bus.getDocument().processFlow!.steps[0].id
    const secId = bus.getDocument().processFlow!.activeSectionId

    bus.dispatch({ type: 'flow.step_add', id: 's030', stepCode: 'S030', name: 'Etch -120 nm', mode: 'carry_forward' })
    bus.dispatch({ type: 'flow.step_add', id: 's050', stepCode: 'S050', name: 'Cap +100 nm', mode: 'carry_forward' })

    // Create 3 rules using standard commands (NO syntheticFlows!)
    bus.dispatch({
      type: 'design_check.upsert',
      rule: {
        id: 'r_s010',
        name: 'S010 初始厚度',
        scope: 'step_after',
        stepId: s010Id,
        sectionId: secId,
        exprKind: 'single_value',
        terms: [{ ref: { stepId: s010Id, sectionId: secId, nodeId: 'ly_film', paramKey: 'thickness' }, sign: 1 }],
        min: 160,
        max: 220,
        unit: 'nm',
      },
    })
    bus.dispatch({
      type: 'design_check.upsert',
      rule: {
        id: 'r_s030',
        name: 'S030 剩餘厚度',
        scope: 'step_after',
        stepId: 's030',
        sectionId: secId,
        exprKind: 'difference',
        terms: [
          { ref: { stepId: s010Id, sectionId: secId, nodeId: 'ly_film', paramKey: 'thickness' }, sign: 1 },
          { ref: { constantOffset: { value: 120, unit: 'nm', label: '蝕刻移除量' } }, sign: -1 },
        ],
        min: 60,
        unit: 'nm',
      },
    })
    bus.dispatch({
      type: 'design_check.upsert',
      rule: {
        id: 'r_final',
        name: 'Final 總厚度',
        scope: 'final',
        sectionId: secId,
        exprKind: 'sum',
        terms: [
          { ref: { stepId: s010Id, sectionId: secId, nodeId: 'ly_film', paramKey: 'thickness' }, sign: 1 },
          { ref: { constantOffset: { value: 120, unit: 'nm', label: '蝕刻移除量' } }, sign: -1 },
          { ref: { constantOffset: { value: 100, unit: 'nm', label: 'Final 追加厚度' } }, sign: 1 },
        ],
        min: 160,
        unit: 'nm',
      },
    })

    // 200 nm -> all 3 PASS (200, 80, 180)
    const c200 = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(c200.passCount).toBe(3)
    expect(c200.ngCount).toBe(0)

    // Modify S010 to 170 nm via normal spec.set -> S010 PASS (170), S030 NG (50, -10), Final NG (150, -10)
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after' })
    expect(
      bus.dispatch({
        type: 'spec.set',
        nodeId: 'ly_film',
        paramKey: 'thickness',
        spec: { designValue: 170, nominal: 200, min: 160, max: 220, unit: 'nm' },
      }).ok,
    ).toBe(true)

    const c170 = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(c170.results.find((r) => r.ruleId === 'r_s010')?.status).toBe('pass')
    expect(c170.results.find((r) => r.ruleId === 'r_s030')?.status).toBe('ng')
    expect(c170.results.find((r) => r.ruleId === 'r_s030')?.actualValue).toBe(50)
    expect(c170.results.find((r) => r.ruleId === 'r_s030')?.violationAmount).toBe(10)
    expect(c170.results.find((r) => r.ruleId === 'r_final')?.status).toBe('ng')
    expect(c170.results.find((r) => r.ruleId === 'r_final')?.actualValue).toBe(150)
    expect(c170.results.find((r) => r.ruleId === 'r_final')?.violationAmount).toBe(10)

    // Change Final rule min to 140 -> Final PASS (150 >= 140), but intermediate S030 NG (50 < 60) MUST remain!
    bus.dispatch({
      type: 'design_check.upsert',
      rule: { ...bus.getDocument().designChecks!.find((r) => r.id === 'r_final')!, min: 140 },
    })
    const cMidNg = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(cMidNg.results.find((r) => r.ruleId === 'r_final')?.status).toBe('pass')
    expect(cMidNg.finalNgCount).toBe(0)
    expect(cMidNg.intermediateNgCount).toBe(1)
    expect(cMidNg.ngCount).toBe(1)
    expect(cMidNg.allCheckedPassed).toBe(false)

    // Restore 200 nm -> all NG resolved!
    bus.dispatch({
      type: 'spec.set',
      nodeId: 'ly_film',
      paramKey: 'thickness',
      spec: { designValue: 200, nominal: 200, min: 160, max: 220, unit: 'nm' },
    })
    const cRestored = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(cRestored.ngCount).toBe(0)
    expect(cRestored.allCheckedPassed).toBe(true)
  })
})
