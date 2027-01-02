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
    id: 'doc_arch_reg',
    name: 'Architect_Regression_Doc',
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

describe('Phase 4 Wave 1 Architect Regressions (4 Core Defects)', () => {
  it('Regression 1: 010 Etch & 010 Clean without formal UID never swap drawings on reorder, and collisions become pendingPairing', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    // Simulate legacy colliding sourceKeys ("Sheet1:010:1") on both 010 Etch and 010 Clean
    expect(
      bus.dispatch({
        type: 'flow.import_steps',
        flowName: 'Collision Flow',
        rows: [
          { sourceKey: 'Sheet1:010:1', stepCode: '010', name: 'Etch', sourceSheet: 'Sheet1', sourceRow: 2 },
          { sourceKey: 'Sheet1:010:1', stepCode: '010', name: 'Clean', sourceSheet: 'Sheet1', sourceRow: 3 },
        ],
      }).ok,
    ).toBe(true)

    const steps = bus.getDocument().processFlow!.steps
    const etchStep = steps.find((s) => s.name === 'Etch')!
    const cleanStep = steps.find((s) => s.name === 'Clean')!

    // Draw distinct layers on Etch and Clean
    bus.setFlowView({ stepId: etchStep.id, viewPhase: 'after' })
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_etch',
          type: 'layer',
          name: 'Etch Drawing',
          x: 40,
          y: 200,
          w: 400,
          h: 40,
          mat: 'oxide',
          label: 'Etch Drawing',
          thin: false,
          visible: true,
          locked: false,
        },
      }).ok,
    ).toBe(true)

    bus.setFlowView({ stepId: cleanStep.id, viewPhase: 'after' })
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_clean',
          type: 'layer',
          name: 'Clean Drawing',
          x: 40,
          y: 160,
          w: 400,
          h: 30,
          mat: 'nitride',
          label: 'Clean Drawing',
          thin: false,
          visible: true,
          locked: false,
        },
      }).ok,
    ).toBe(true)

    // Re-import with swapped order (010 Clean first, 010 Etch second), STILL with colliding sourceKey!
    const swappedRows = [
      { sourceKey: 'Sheet1:010:1', stepCode: '010', name: 'Clean', sourceSheet: 'Sheet1', sourceRow: 2 },
      { sourceKey: 'Sheet1:010:1', stepCode: '010', name: 'Etch', sourceSheet: 'Sheet1', sourceRow: 3 },
    ]
    const preview = previewReimportSteps(bus.getDocument().processFlow!.steps, swappedRows, bus.getDocument())
    expect(preview.matched.length).toBe(2)
    expect(preview.removed.length).toBe(0)
    expect(preview.pendingPairing.length).toBe(0)
    expect(preview.matched.find((m) => m.incoming.name === 'Clean')?.existingId).toBe(cleanStep.id)
    expect(preview.matched.find((m) => m.incoming.name === 'Etch')?.existingId).toBe(etchStep.id)

    expect(bus.dispatch({ type: 'flow.import_steps', rows: swappedRows }).ok).toBe(true)
    const afterSteps = bus.getDocument().processFlow!.steps
    const afterClean = afterSteps.find((s) => s.id === cleanStep.id)!
    const afterEtch = afterSteps.find((s) => s.id === etchStep.id)!
    expect(afterClean.name).toBe('Clean')
    expect(afterClean.order).toBe(1)
    expect(afterEtch.name).toBe('Etch')
    expect(afterEtch.order).toBe(2)
    // Verify drawings stayed on their exact original steps!
    const secId = bus.getDocument().processFlow!.activeSectionId
    expect(JSON.stringify(afterEtch.sections[secId])).toContain('ly_etch')
    expect(JSON.stringify(afterClean.sections[secId])).toContain('ly_clean')

    // Now test truly ambiguous duplicate (010, RCA Clean) x2 without UID -> MUST be pendingPairing, never guessed by order!
    const ambigExisting = [
      { id: 'dup1', stepCode: '010', name: 'RCA Clean', order: 1, sections: {} },
      { id: 'dup2', stepCode: '010', name: 'RCA Clean', order: 2, sections: {} },
    ]
    const ambigPreview = previewReimportSteps(ambigExisting, [
      { stepCode: '010', name: 'RCA Clean', sourceRow: 2 },
      { stepCode: '010', name: 'RCA Clean', sourceRow: 3 },
    ])
    expect(ambigPreview.matched.length).toBe(0)
    expect(ambigPreview.pendingPairing.length).toBe(2)
    expect(ambigPreview.removed.length).toBe(2)
    expect(ambigPreview.removed.every((r) => r.ambiguousCandidate)).toBe(true)
  })

  it('Regression 2: unit changes (100 nm -> 100 um) appear in preview and match apply, while 1000 nm -> 1 um distinguishes display-only change', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    expect(
      bus.dispatch({
        type: 'flow.import_steps',
        flowName: 'Unit Flow',
        rows: [
          { sourceKey: 'UID-1', stepCode: 'S010', name: 'Oxide Dep', rawParams: { value: 100 }, rawUnit: 'nm', keyStep: false, sourceNote: 'init' },
          { sourceKey: 'UID-2', stepCode: 'S020', name: 'Poly Dep', rawParams: { value: 1000 }, rawUnit: 'nm', keyStep: true },
        ],
      }).ok,
    ).toBe(true)

    const updatedRows = [
      // 100 nm -> 100 um (1000x engineering value change!) + keyStep flipped + note cleared
      { sourceKey: 'UID-1', stepCode: 'S010', name: 'Oxide Dep', rawParams: { value: 100 }, rawUnit: 'μm', keyStep: true, sourceNote: '' },
      // 1000 nm -> 1 um (display-only unit change, equivalent engineering value!)
      { sourceKey: 'UID-2', stepCode: 'S020', name: 'Poly Dep', rawParams: { value: 1 }, rawUnit: 'μm', keyStep: true },
    ]

    const docBefore = JSON.stringify(bus.getDocument())
    const preview = previewReimportSteps(bus.getDocument().processFlow!.steps, updatedRows, bus.getDocument())
    // Cancel / preview only -> zero mutation
    expect(JSON.stringify(bus.getDocument())).toBe(docBefore)

    expect(preview.modifiedCount).toBe(2)
    expect(preview.unchangedCount).toBe(0)

    const m1 = preview.matched.find((m) => m.incoming.sourceKey === 'UID-1')!
    expect(m1.modified).toBe(true)
    expect(m1.hasEngineeringChange).toBe(true)
    expect(m1.changeDetails.some((c) => c.kind === 'engineering_value')).toBe(true)
    expect(m1.changeDetails.some((c) => c.field === 'keyStep')).toBe(true)
    expect(m1.changeDetails.some((c) => c.field === 'sourceNote' && c.kind === 'cleared')).toBe(true)

    const m2 = preview.matched.find((m) => m.incoming.sourceKey === 'UID-2')!
    expect(m2.modified).toBe(true)
    expect(m2.hasEngineeringChange).toBe(false)
    expect(m2.changeDetails.some((c) => c.kind === 'unit_display_only')).toBe(true)

    // Apply and verify applied fields === preview.nextPatch!
    expect(bus.dispatch({ type: 'flow.import_steps', rows: updatedRows }).ok).toBe(true)
    const s1 = bus.getDocument().processFlow!.steps.find((s) => s.sourceKey === 'UID-1')!
    const s2 = bus.getDocument().processFlow!.steps.find((s) => s.sourceKey === 'UID-2')!
    expect(s1.rawUnit).toBe('μm')
    expect(s1.keyStep).toBe(true)
    expect(s1.sourceNote).toBeUndefined()
    expect(s2.rawParams).toEqual({ value: 1 })
    expect(s2.rawUnit).toBe('μm')
  })

  it('Regression 3: mixed batch [node.update, flow.set_active(final)] persists edit to original step, and reverse order rejects atomically', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_n',
          type: 'layer',
          name: 'N',
          x: 40,
          y: 200,
          w: 400,
          h: 40,
          mat: 'oxide',
          label: 'N',
          thin: false,
          visible: true,
          locked: false,
        },
      }).ok,
    ).toBe(true)
    expect(
      bus.dispatch({
        type: 'flow.init',
        name: 'Mixed Batch Flow',
        seedFromCurrentArtboard: true,
        initialStepCode: 'S010',
        initialStepName: 'Init',
      }).ok,
    ).toBe(true)
    const s010Id = bus.getDocument().processFlow!.steps[0].id

    // Mixed batch: node.update (N -> NEW) THEN flow.set_active('final')
    const mixedRes = bus.dispatchBatch([
      { type: 'node.update', id: 'ly_n', patch: { name: 'NEW', label: 'NEW' } },
      { type: 'flow.set_active', stepId: 'final' },
    ])
    expect(mixedRes.ok).toBe(true)
    expect(bus.getDocument().processFlow!.activeStepId).toBe('final')
    expect(bus.getDocument().nodes.ly_n.name).toBe('NEW')

    // Re-project and reload -> NEW MUST still be persisted on S010 and Final!
    const reloaded = validateDocument(JSON.parse(serializeDocument(bus.getDocument())))
    expect(reloaded.ok).toBe(true)
    if (!reloaded.ok || !reloaded.document) throw new Error('expected ok')
    const tl = resolveFlowWithBus(reloaded.document)
    expect(tl!.byStepId[s010Id].after.nodes.ly_n.name).toBe('NEW')
    expect(tl!.finalView.snapshot.nodes.ly_n.name).toBe('NEW')

    // Undo restores original 'N' and activeStepId = S010; Redo restores 'NEW' and 'final'
    expect(bus.undo()).toBe(true)
    expect(bus.getDocument().nodes.ly_n.name).toBe('N')
    expect(bus.getDocument().processFlow!.activeStepId).toBe(s010Id)
    expect(bus.redo()).toBe(true)
    expect(bus.getDocument().nodes.ly_n.name).toBe('NEW')
    expect(bus.getDocument().processFlow!.activeStepId).toBe('final')

    // Reverse order: [flow.set_active('final'), node.update] from S010 -> MUST reject atomically with zero side effects!
    bus.setFlowView({ stepId: s010Id, viewPhase: 'after' })
    const reverseRes = bus.dispatchBatch([
      { type: 'flow.set_active', stepId: 'final' },
      { type: 'node.update', id: 'ly_n', patch: { name: 'ILLEGAL' } },
    ])
    expect(reverseRes.ok).toBe(false)
    expect(bus.getDocument().processFlow!.activeStepId).toBe(s010Id)
    expect(bus.getDocument().nodes.ly_n.name).toBe('NEW')

    // Variant creation + node.update in same batch -> persists ONLY to new variant, never pollutes Baseline!
    const varBatchRes = bus.dispatchBatch([
      { type: 'flow.variant_create', id: 'var_exp', name: 'Exp A', activate: true },
      { type: 'node.update', id: 'ly_n', patch: { name: 'EXP_ONLY' } },
    ])
    expect(varBatchRes.ok).toBe(true)
    const tlExp = resolveFlowWithBus(bus.getDocument(), undefined, 'var_exp')
    const tlBase = resolveFlowWithBus(bus.getDocument(), undefined, bus.getDocument().processFlow!.variants[0].id)
    expect(tlExp!.finalView.snapshot.nodes.ly_n.name).toBe('EXP_ONLY')
    expect(tlBase!.finalView.snapshot.nodes.ly_n.name).toBe('NEW')
  })

  it('Regression 4: step_before / step_after / final rules NEVER false-PASS when timeline is missing, while single_doc still works', () => {
    const bus = new ProfileCommandBus(createBlankDoc())
    // Add a layer with valid 200 nm thickness on a document WITHOUT processFlow
    expect(
      bus.dispatch({
        type: 'node.add',
        node: {
          id: 'ly_solo',
          type: 'layer',
          name: 'Solo Oxide',
          x: 40,
          y: 200,
          w: 400,
          h: 40,
          mat: 'oxide',
          label: 'Solo Oxide',
          thin: false,
          visible: true,
          locked: false,
          specs: { thickness: { designValue: 200, nominal: 200, min: 150, max: 250, unit: 'nm' } },
        },
      }).ok,
    ).toBe(true)

    const doc = bus.getDocument()
    expect(doc.processFlow).toBeUndefined()

    const rSingle = evaluateDesignRule(
      doc,
      {
        id: 'chk_single',
        name: 'Single Doc Check',
        scope: 'single_doc',
        exprKind: 'single_value',
        terms: [{ ref: { nodeId: 'ly_solo', paramKey: 'thickness' }, sign: 1 }],
        min: 150,
        max: 250,
        unit: 'nm',
      },
      null,
    )
    expect(rSingle.status).toBe('pass')

    for (const scope of ['step_before', 'step_after', 'final'] as const) {
      const rFlow = evaluateDesignRule(
        doc,
        {
          id: `chk_${scope}`,
          name: `Flow ${scope} Check`,
          scope,
          stepId: scope === 'final' ? undefined : 'stp_missing',
          exprKind: 'single_value',
          terms: [{ ref: { nodeId: 'ly_solo', paramKey: 'thickness' }, sign: 1 }],
          min: 150,
          max: 250,
          unit: 'nm',
        },
        null,
      )
      expect(rFlow.status).not.toBe('pass')
      expect(rFlow.status).toBe('insufficient_data')
    }

    // Even evaluateAllDesignChecks must NOT report allCheckedPassed when a flow-scoped rule exists without timeline
    doc.designChecks = [
      {
        id: 'chk_final_no_flow',
        name: 'Final Without Flow',
        scope: 'final',
        exprKind: 'single_value',
        terms: [{ ref: { nodeId: 'ly_solo', paramKey: 'thickness' }, sign: 1 }],
        min: 150,
        unit: 'nm',
      },
    ]
    const summary = evaluateAllDesignChecks(doc, null)
    expect(summary.allCheckedPassed).toBe(false)
    expect(summary.insufficientCount).toBe(1)
  })
})
