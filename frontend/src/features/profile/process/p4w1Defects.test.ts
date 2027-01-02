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

describe('Phase 4 Wave 1 Convergence: 4 Confirmed Defects & Data Consistency', () => {
  it('Defect 1: protects existing steps with drawings on Excel re-import, previews diffs, and supports 1x Undo/Redo', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_init',
          type: 'layer',
          name: 'Base Oxide',
          x: 80,
          y: 300,
          w: 600,
          h: 40,
          mat: 'oxide',
          label: 'Base Oxide',
          thin: false,
          visible: true,
          locked: false,
          specs: {
            thickness: {
              designValue: 200,
              nominal: 200,
              min: 160,
              max: 220,
              unit: 'nm',
              measurements: [{ id: 'm1', value: 198, unit: 'nm', source: 'TEM', calibrated: true }],
            },
          },
        },
      }).ok,
    ).toBe(true)

    expect(
      bus.dispatch({
        type: 'flow.init',
        name: 'My Flow',
        seedFromCurrentArtboard: true,
        initialStepCode: 'S010',
        initialStepName: 'Initial Oxide Dep',
      }).ok,
    ).toBe(true)

    const s010Id = bus.getDocument().processFlow!.steps[0].id

    // Preview reimport with only S020 -> S010 must be flagged as removed WITH drawing work & measurements!
    const preview = previewReimportSteps(
      bus.getDocument().processFlow!.steps,
      [{ stepCode: 'S020', name: 'Etch Back', sourceRow: 2, sourceSheet: 'Sheet1' }],
      bus.getDocument(),
    )
    expect(preview.added.length).toBe(1)
    expect(preview.removed.length).toBe(1)
    expect(preview.removedWithWorkCount).toBe(1)
    expect(preview.removed[0].hasDrawingWork).toBe(true)
    expect(preview.removed[0].hasMeasurements).toBe(true)
    // Preview must NOT mutate document
    expect(bus.getDocument().processFlow!.steps.length).toBe(1)

    // Direct import without unmatchedPolicy / keepUnmatched MUST fail safely (no silent deletion!)
    const blocked = bus.dispatch({
      type: 'flow.import_steps',
      rows: [{ stepCode: 'S020', name: 'Etch Back' }],
    })
    expect(blocked.ok).toBe(false)
    expect(bus.getDocument().processFlow!.steps.map((s) => s.stepCode)).toEqual(['S010'])

    // Explicit keep policy preserves S010 AND adds S020 in a single Undoable transaction
    const kept = bus.dispatch({
      type: 'flow.import_steps',
      rows: [{ stepCode: 'S020', name: 'Etch Back' }],
      unmatchedPolicy: 'keep',
    })
    expect(kept.ok).toBe(true)
    expect(bus.getDocument().processFlow!.steps.some((s) => s.id === s010Id)).toBe(true)
    expect(bus.getDocument().processFlow!.steps.some((s) => s.stepCode === 'S020')).toBe(true)

    // 1x Undo restores original 1-step flow
    expect(bus.undo()).toBe(true)
    expect(bus.getDocument().processFlow!.steps.map((s) => s.stepCode)).toEqual(['S010'])
    // 1x Redo restores 2-step flow
    expect(bus.redo()).toBe(true)
    expect(bus.getDocument().processFlow!.steps.length).toBe(2)

    // Duplicate names, leading zeros, same stepCode different instances, reordering, cross-sheet, same-file reimport
    const complexExisting = [
      { id: 'a1', sourceKey: 'S1:0010:1', stepCode: '0010', name: 'RCA Clean', order: 1, sourceSheet: 'S1', sections: {} },
      { id: 'a2', sourceKey: 'S1:0010:2', stepCode: '0010', name: 'RCA Clean', order: 2, sourceSheet: 'S1', sections: {} },
      { id: 'a3', sourceKey: 'S1:0020:1', stepCode: '0020', name: 'Gate Ox', order: 3, sourceSheet: 'S1', sections: {} },
    ]
    // Re-importing identical file -> 0 added, 0 removed, 3 unchanged
    const sameDiff = previewReimportSteps(complexExisting, [
      { sourceKey: 'S1:0010:1', stepCode: '0010', name: 'RCA Clean', sourceSheet: 'S1' },
      { sourceKey: 'S1:0010:2', stepCode: '0010', name: 'RCA Clean', sourceSheet: 'S1' },
      { sourceKey: 'S1:0020:1', stepCode: '0020', name: 'Gate Ox', sourceSheet: 'S1' },
    ])
    expect(sameDiff.unchangedCount).toBe(3)
    expect(sameDiff.added.length).toBe(0)
    expect(sameDiff.removed.length).toBe(0)

    // Cross-sheet + reordered + leading zeros preserved:
    // 0020 Gate Ox uniquely matches across sheets; duplicate (0010, RCA Clean) without matching UID MUST become pendingPairing (never guessed by order!)
    const crossSheetDiff = previewReimportSteps(complexExisting, [
      { sourceKey: 'S2:0020:1', stepCode: '0020', name: 'Gate Ox', sourceSheet: 'S2' },
      { sourceKey: 'S2:0010:1', stepCode: '0010', name: 'RCA Clean', sourceSheet: 'S2' },
      { sourceKey: 'S2:0010:2', stepCode: '0010', name: 'RCA Clean', sourceSheet: 'S2' },
    ])
    expect(crossSheetDiff.matched.length).toBe(1)
    expect(crossSheetDiff.matched[0].existingId).toBe('a3')
    expect(crossSheetDiff.movedCount).toBe(1)
    expect(crossSheetDiff.pendingPairingCount).toBe(2)
    expect(crossSheetDiff.removed.length).toBe(2)
  })

  it('Defect 2: step_before rule reads incoming (before) value even when term specifies stepId, and phase is orthogonal to stepId', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ly_1',
        type: 'layer',
        name: 'Oxide',
        x: 100,
        y: 200,
        w: 400,
        h: 40,
        mat: 'oxide',
        label: 'Oxide',
        thin: false,
        visible: true,
        locked: false,
        specs: { thickness: { designValue: 50, unit: 'nm' } },
      },
    })
    bus.dispatch({ type: 'flow.init', name: 'F', seedFromCurrentArtboard: true, initialStepCode: 'S010', initialStepName: 'Init' })
    const secId = bus.getDocument().processFlow!.activeSectionId

    // Add S020 where thickness becomes 100 nm
    bus.dispatch({
      type: 'flow.step_add',
      id: 'stp_020',
      stepCode: 'S020',
      name: 'Oxide Dep',
      mode: 'delta_commands',
      commands: [{ type: 'spec.set', nodeId: 'ly_1', paramKey: 'thickness', spec: { designValue: 100, unit: 'nm' } }],
    })

    // Rule A: step_before on stp_020 WITH ref.stepId='stp_020' -> MUST read 50 nm -> NG!
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_before_with_id',
          name: 'S020 Before (with stepId)',
          scope: 'step_before',
          stepId: 'stp_020',
          sectionId: secId,
          exprKind: 'single_value',
          terms: [{ ref: { stepId: 'stp_020', sectionId: secId, nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 }],
          min: 60,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    // Rule B: step_before on stp_020 WITHOUT ref.stepId -> MUST ALSO read 50 nm -> NG!
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_before_no_id',
          name: 'S020 Before (no stepId)',
          scope: 'step_before',
          stepId: 'stp_020',
          sectionId: secId,
          exprKind: 'single_value',
          terms: [{ ref: { sectionId: secId, nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 }],
          min: 60,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    // Rule C: step_after on stp_020 -> reads 100 nm -> PASS!
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_after',
          name: 'S020 After',
          scope: 'step_after',
          stepId: 'stp_020',
          sectionId: secId,
          exprKind: 'single_value',
          terms: [{ ref: { stepId: 'stp_020', phase: 'after', sectionId: secId, nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 }],
          min: 60,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    // Rule D: cross-step difference (S020 after 100 - S020 before 50 = 50 nm growth)
    expect(
      bus.dispatch({
        type: 'design_check.upsert',
        rule: {
          id: 'chk_growth',
          name: 'S020 Net Growth',
          scope: 'step_after',
          stepId: 'stp_020',
          sectionId: secId,
          exprKind: 'difference',
          terms: [
            { ref: { stepId: 'stp_020', phase: 'after', sectionId: secId, nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 },
            { ref: { stepId: 'stp_020', phase: 'before', sectionId: secId, nodeId: 'ly_1', paramKey: 'thickness' }, sign: -1 },
          ],
          min: 40,
          max: 60,
          unit: 'nm',
        },
      }).ok,
    ).toBe(true)

    const summary = evaluateAllDesignChecks(bus.getDocument(), resolveFlowWithBus(bus.getDocument()))
    const rA = summary.results.find((r) => r.ruleId === 'chk_before_with_id')!
    const rB = summary.results.find((r) => r.ruleId === 'chk_before_no_id')!
    const rC = summary.results.find((r) => r.ruleId === 'chk_after')!
    const rD = summary.results.find((r) => r.ruleId === 'chk_growth')!

    expect(rA.status).toBe('ng')
    expect(rA.actualValue).toBe(50)
    expect(rB.status).toBe('ng')
    expect(rB.actualValue).toBe(50)
    expect(rC.status).toBe('pass')
    expect(rC.actualValue).toBe(100)
    expect(rD.status).toBe('pass')
    expect(rD.actualValue).toBe(50)
  })

  it('Defect 3: incomplete flow with pending step NEVER declares Final PASS, while showing reference value', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ly_1',
        type: 'layer',
        name: 'Oxide',
        x: 100,
        y: 200,
        w: 400,
        h: 40,
        mat: 'oxide',
        label: 'Oxide',
        thin: false,
        visible: true,
        locked: false,
        specs: { thickness: { designValue: 100, unit: 'nm' } },
      },
    })
    bus.dispatch({ type: 'flow.init', name: 'F', seedFromCurrentArtboard: true, initialStepCode: 'S010', initialStepName: 'Init' })
    const secId = bus.getDocument().processFlow!.activeSectionId
    bus.dispatch({ type: 'flow.step_add', id: 'stp_020', stepCode: 'S020', name: 'Unconfirmed Step', mode: 'pending' })
    bus.dispatch({
      type: 'design_check.upsert',
      rule: {
        id: 'chk_final',
        name: 'Final Thick',
        scope: 'final',
        sectionId: secId,
        exprKind: 'single_value',
        terms: [{ ref: { sectionId: secId, nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 }],
        min: 60,
        unit: 'nm',
      },
    })

    const tl = resolveFlowWithBus(bus.getDocument())!
    expect(tl.finalView.isComplete).toBe(false)
    expect(tl.finalView.pendingCount).toBe(1)

    const summary = evaluateAllDesignChecks(bus.getDocument(), tl)
    const rFinal = summary.results.find((r) => r.ruleId === 'chk_final')!
    expect(rFinal.status).toBe('needs_review')
    expect(rFinal.reason).toContain('100 nm')
    expect(summary.allCheckedPassed).toBe(false)

    // Once S020 is explicitly set to carry_forward, Final becomes complete and PASSES!
    bus.dispatch({ type: 'flow.step_set_mode', stepIds: ['stp_020'], mode: 'carry_forward' })
    const tlComplete = resolveFlowWithBus(bus.getDocument())!
    expect(tlComplete.finalView.isComplete).toBe(true)
    const summaryComplete = evaluateAllDesignChecks(bus.getDocument(), tlComplete)
    expect(summaryComplete.results.find((r) => r.ruleId === 'chk_final')?.status).toBe('pass')
  })

  it('Defect 4: rejects incomplete cross-layer formulas (difference/sum/distance) both at command level and raw JSON eval, and guards sloped-trench distance', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ly_1',
        type: 'layer',
        name: 'Oxide',
        x: 100,
        y: 200,
        w: 400,
        h: 40,
        mat: 'oxide',
        label: 'Oxide',
        thin: false,
        visible: true,
        locked: false,
        specs: { thickness: { designValue: 100, unit: 'nm' } },
      },
    })
    bus.dispatch({
      type: 'node.add',
      node: {
        id: 'tr_sloped',
        type: 'trench',
        name: 'Sloped Trench',
        x: 200,
        y: 100,
        w: 100,
        h: 120,
        taper: 12,
        radius: 10,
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
    })

    // 1. Command rejects 1-term difference
    const badDiff = bus.dispatch({
      type: 'design_check.upsert',
      rule: {
        id: 'bad_diff',
        name: 'Incomplete Diff',
        scope: 'single_doc',
        exprKind: 'difference',
        terms: [{ ref: { nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 }],
        min: 60,
        unit: 'nm',
      },
    })
    expect(badDiff.ok).toBe(false)

    // 2. Direct evaluation (bypassing UI/command via raw JSON) STILL refuses to PASS!
    const rawEval = evaluateDesignRule(
      bus.getDocument(),
      {
        id: 'raw_bad_diff',
        name: 'Raw Incomplete Diff',
        scope: 'single_doc',
        exprKind: 'difference',
        terms: [{ ref: { nodeId: 'ly_1', paramKey: 'thickness' }, sign: 1 }],
        min: 60,
        unit: 'nm',
      },
      null,
    )
    expect(rawEval.status).toBe('insufficient_data')

    // 3. Sloped trench distance MUST NOT fake AABB spacing -> needs_review
    const slopedDist = evaluateDesignRule(
      bus.getDocument(),
      {
        id: 'sloped_dist',
        name: 'Sloped Distance',
        scope: 'single_doc',
        exprKind: 'distance',
        terms: [
          { ref: { nodeId: 'ly_1', direction: 'vertical' }, sign: 1 },
          { ref: { nodeId: 'tr_sloped', direction: 'vertical' }, sign: 1 },
        ],
        min: 10,
        unit: 'nm',
      },
      null,
    )
    expect(slopedDist.status).toBe('needs_review')
    expect(slopedDist.reason).toContain('斜壁')
  })

})
