import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { analyzeUpstreamImpact, previewReimportSteps } from './engine'
import { resolveFlowWithBus } from './replayAdapter'
import { diffDesignChecks, evaluateAllDesignChecks } from './specChecker'
import { create20StepDemoDocument, create356StepSyntheticDocument } from './syntheticFlows'
import { serializeDocument, validateDocument } from '../document/validator'

describe('Phase 4 Wave 1: Process Timeline, Selective Propagation, 356-Step Perf & Cross-Layer Spec Checks', () => {
  it('runs the mandatory 200 -> 170 nm cross-layer NG scenario (S010 pass, S030 NG -10 nm, Final NG -10 nm) with source traceability and Undo/Redo', () => {
    const bus = new ProfileCommandBus(create20StepDemoDocument())

    // Initial state: S010=200 nm (160-220), S030=80 nm (>=60), Final=180 nm (>=160) -> all pass!
    const tlBefore = resolveFlowWithBus(bus.getDocument())!
    const chkBefore = evaluateAllDesignChecks(bus.getDocument(), tlBefore)
    expect(chkBefore.ngCount).toBe(0)
    expect(chkBefore.passCount).toBe(3)
    expect(chkBefore.allCheckedPassed).toBe(true)

    // Modify S010 initial film thickness from 200 nm -> 170 nm (designValue ONLY; spec bounds 160-220 untouched!)
    const s010Snap = JSON.parse(JSON.stringify(bus.getDocument().processFlow!.steps[0].sections.sec_aa.checkpoint!))
    s010Snap.nodes.ly_s010_film.specs.thickness.designValue = 170
    expect(
      bus.dispatch({
        type: 'flow.step_set_mode',
        stepIds: ['stp_010'],
        mode: 'checkpoint',
        checkpoint: s010Snap,
      }).ok,
    ).toBe(true)

    const tlAfter = resolveFlowWithBus(bus.getDocument())!
    const chkAfter = evaluateAllDesignChecks(bus.getDocument(), tlAfter)

    const rS010 = chkAfter.results.find((r) => r.ruleId === 'chk_s010_init')!
    const rS030 = chkAfter.results.find((r) => r.ruleId === 'chk_s030_rem')!
    const rFinal = chkAfter.results.find((r) => r.ruleId === 'chk_final_total')!

    expect(rS010.status).toBe('pass')
    expect(rS010.actualValue).toBe(170)

    expect(rS030.status).toBe('ng')
    expect(rS030.actualValue).toBe(50)
    expect(rS030.violationAmount).toBe(10)
    expect(rS030.violationSide).toBe('below')
    expect(rS030.sourceRefs.some((s) => s.stepId === 'stp_010' && s.nodeId === 'ly_s010_film')).toBe(true)

    expect(rFinal.status).toBe('ng')
    expect(rFinal.actualValue).toBe(150)
    expect(rFinal.violationAmount).toBe(10)
    expect(rFinal.violationSide).toBe('below')
    expect(rFinal.sourceRefs.some((s) => s.stepId === 'stp_010')).toBe(true)

    // Diff before vs after: 2 new NG
    const delta = diffDesignChecks(chkBefore, chkAfter)
    expect(delta.newNg.length).toBe(2)
    expect(delta.persistentNg.length).toBe(0)
    expect(delta.resolvedNg.length).toBe(0)

    // Hiding a layer does NOT change design check results!
    const hiddenSnap = JSON.parse(JSON.stringify(bus.getDocument().processFlow!.steps[0].sections.sec_aa.checkpoint!))
    hiddenSnap.nodes.ly_s010_film.visible = false
    expect(bus.dispatch({ type: 'flow.step_set_mode', stepIds: ['stp_010'], mode: 'checkpoint', checkpoint: hiddenSnap }).ok).toBe(true)
    const chkHidden = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(chkHidden.ngCount).toBe(2)

    // Even if Final rule is removed (Final has no NG), intermediate S030 NG MUST remain in summary!
    expect(bus.dispatch({ type: 'design_check.delete', ruleId: 'chk_final_total' }).ok).toBe(true)
    const chkNoFinal = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(chkNoFinal.finalNgCount).toBe(0)
    expect(chkNoFinal.intermediateNgCount).toBe(1)
    expect(chkNoFinal.ngCount).toBe(1)
    expect(chkNoFinal.allCheckedPassed).toBe(false)

    // Undo back to initial -> 0 NG
    expect(bus.undo()).toBe(true) // undo delete final rule
    expect(bus.undo()).toBe(true) // undo hide layer
    expect(bus.undo()).toBe(true) // undo 200 -> 170 nm
    const chkRestored = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(chkRestored.ngCount).toBe(0)
    expect(chkRestored.allCheckedPassed).toBe(true)
  })

  it('protects manual_override, independent branches, experimental variants, and rejects cyclic dependencies', () => {
    const bus = new ProfileCommandBus(create20StepDemoDocument())

    // 1. Impact analysis when editing S040 (Gate Trench): S050/S060 recompute, S070 manual_override protected, S110 independent branch skipped
    const impact = analyzeUpstreamImpact(bus.getDocument(), 'stp_040', 'sec_aa')!
    expect(impact.recomputeIds).toContain('stp_050')
    expect(impact.recomputeIds).toContain('stp_060')
    expect(impact.protectedManualIds).toContain('stp_070')
    expect(impact.skippedIndependentIds).toContain('stp_110')

    // 2. Create Exp A variant and modify S010 inside Exp A -> Baseline must remain 100% untouched!
    expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_exp_a', name: 'Exp A (170nm)', activate: true }).ok).toBe(true)
    const s010ExpSnap = JSON.parse(JSON.stringify(bus.getDocument().processFlow!.steps[0].sections.sec_aa.checkpoint!))
    s010ExpSnap.nodes.ly_s010_film.specs.thickness.designValue = 170
    expect(bus.dispatch({ type: 'flow.step_set_mode', stepIds: ['stp_010'], mode: 'checkpoint', checkpoint: s010ExpSnap }).ok).toBe(true)

    const expChk = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument(), 'sec_aa', 'var_exp_a'))
    const baseChk = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument(), 'sec_aa', 'var_base'))
    expect(expChk.ngCount).toBe(2)
    expect(baseChk.ngCount).toBe(0) // Baseline NOT contaminated!

    // 3. Reject cyclic upstream dependency
    const cycRes = bus.dispatch({
      type: 'flow.step_set_mode',
      stepIds: ['stp_020'],
      mode: 'carry_forward',
      upstreamStepIds: ['stp_040'],
    })
    // Now make stp_040 depend on stp_020 -> cycle!
    expect(cycRes.ok).toBe(true)
    const cycFail = bus.dispatch({
      type: 'flow.step_set_mode',
      stepIds: ['stp_040'],
      mode: 'carry_forward',
      upstreamStepIds: ['stp_020'],
    })
    expect(cycFail.ok).toBe(false)

    // 4. AI cannot mutate or delete design check bounds
    const aiBlock = bus.dispatch(
      { type: 'design_check.delete', ruleId: 'chk_s030_rem' },
      { provenance: 'ai_candidate' },
    )
    expect(aiBlock.ok).toBe(false)
    if (!aiBlock.ok) expect(aiBlock.code).toBe('PROVENANCE_PROTECTED')
  })

  it('handles edge cases: duplicate-term prevention, nominal-only not pass, cross-section & different-location guards', () => {
    const bus = new ProfileCommandBus(create20StepDemoDocument())

    // Duplicate term sum -> needs_review
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_dup',
          name: 'Dup Sum',
          scope: 'step_after',
          stepId: 'stp_010',
          sectionId: 'sec_aa',
          exprKind: 'sum',
          terms: [
            { ref: { stepId: 'stp_010', sectionId: 'sec_aa', nodeId: 'ly_s010_film', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
            { ref: { stepId: 'stp_010', sectionId: 'sec_aa', nodeId: 'ly_s010_film', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
          ],
          max: 500,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    // Different location sum -> needs_review
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_diff_loc',
          name: 'Diff Loc',
          scope: 'final',
          sectionId: 'sec_aa',
          exprKind: 'sum',
          terms: [
            { ref: { stepId: 'stp_010', sectionId: 'sec_aa', nodeId: 'ly_s010_film', paramKey: 'thickness', location: 'gate_center' }, sign: 1 },
            { ref: { stepId: 'stp_130', sectionId: 'sec_aa', nodeId: 'ly_ild_cap', paramKey: 'thickness', location: 'edge_ring' }, sign: 1 },
          ],
          max: 500,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    // Nominal-only rule (no min/max) -> reference_only (NOT pass!)
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_nom_only',
          name: 'Nominal Only',
          scope: 'step_after',
          stepId: 'stp_010',
          sectionId: 'sec_aa',
          exprKind: 'single_value',
          terms: [{ ref: { stepId: 'stp_010', sectionId: 'sec_aa', nodeId: 'ly_s010_film', paramKey: 'thickness' }, sign: 1 }],
          nominal: 200,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    const summary = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    expect(summary.results.find((r) => r.ruleId === 'chk_dup')?.status).toBe('needs_review')
    expect(summary.results.find((r) => r.ruleId === 'chk_diff_loc')?.status).toBe('needs_review')
    expect(summary.results.find((r) => r.ruleId === 'chk_nom_only')?.status).toBe('reference_only')
  })

  it('resolves 356-step synthetic flow quickly, preserves leading zeros & pending gaps, and previews re-import diffs safely', () => {
    const doc = create356StepSyntheticDocument()
    expect(doc.processFlow!.steps.length).toBe(356)
    expect(doc.processFlow!.steps[20].stepCode).toBe('0210') // Leading zero preserved!

    const t0 = performance.now()
    const tl = resolveFlowWithBus(doc)!
    const elapsedMs = performance.now() - t0
    expect(tl.steps.length).toBe(356)
    // Pending steps must NOT be disguised as complete!
    expect(tl.finalView.pendingCount).toBeGreaterThan(0)
    expect(tl.finalView.isComplete).toBe(false)
    expect(tl.finalView.gapSummary).toContain('待補')
    // Must resolve 356 steps well within 500 ms (typically < 30 ms)
    expect(elapsedMs).toBeLessThan(500)

    // Re-import diff preserves stable IDs when inserting a step and reordering
    const incoming = [
      { sourceKey: 'SIC20-0010', stepCode: 'S010', name: 'Substrate & Initial Dielectric Dep' },
      { sourceKey: 'NEW-0015', stepCode: 'S015', name: 'New Inserted Clean' },
      { sourceKey: 'SIC20-0020', stepCode: 'S020', name: 'N- Drift EPI Growth' },
    ]
    const diff = previewReimportSteps(doc.processFlow!.steps.slice(0, 3), incoming)
    expect(diff.matched.length).toBe(2)
    expect(diff.added.length).toBe(1)
    expect(diff.removed.length).toBe(1)
    expect(diff.matched[1].existingId).toBe('stp_020')
    expect(diff.matched[1].moved).toBe(true)

    // Save/reopen round-trip
    const reopened = validateDocument(JSON.parse(serializeDocument(doc)))
    expect(reopened.ok).toBe(true)
    expect(reopened.document?.processFlow?.steps.length).toBe(356)
  })
})
